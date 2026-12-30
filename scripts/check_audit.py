"""Independent consistency check for a completed recovery export, using only Python.

Usage: python3 scripts/check_audit.py INV-1048-audit.json
Trusts the supplied inputs. It cannot authenticate a fabricated ledger.
"""
import argparse
import json
from decimal import Decimal
from itertools import product
from pathlib import Path

SOURCES = {
    "receipt": (1, {"receipt"}),
    "policy": (1, {"policy"}),
    "origin": (3, {"origin"}),
    "journal": (3, {"receipt", "policy"}),
}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def money(cents):
    require(type(cents) is int and 0 <= cents <= 199_999_999_998, "Invalid minor units")
    return Decimal(cents).scaleb(-2)


def check(data):
    invoice, result = data["inv"], data["check"]
    order = result["order"]
    require(data["phase"] == "done" and data["role"] == "reviewer", "Completed reviewer run required")
    require(result["rule"] == "Overbilling" and not invoice.get("imported"), "Not a supported fixture")
    for key in ("unit", "po", "vendor"):
        require(invoice[key] == order[key], "Mismatch in " + key)
    require(invoice["id"] != order["paid"], "Settled invoice")
    total = money(invoice["base"]) + money(invoice["extra"])
    delta = total - money(order["cents"])
    require(total == money(result["total"]), "Incorrect total")
    require(delta == money(result["delta"]) == money(invoice["extra"]) > 0, "Incorrect excess")

    log = data["audit"]
    require([x["rev"] for x in log] == list(range(data["rev"] + 1)), "Revision gap")
    require(log[0]["kind"] == "Checked invoice", "Unexpected first event")
    require(log[-1]["kind"] == "Audit exported", "Expected an export")
    evidence, spent, timeout, decision = {}, 0, None, None
    for row in log[1:]:
        kind = row["kind"]
        if kind == "Audit exported":
            continue
        require(decision is None, "State mutation after resolution")
        if kind == "Timeout":
            require(timeout is None and 1 <= row["budget"] <= 6, "Invalid attempt")
            timeout = row
            continue
        require(timeout, "Use a recovery lab run with an injected fault")
        if kind == "Read evidence":
            cost, fields = SOURCES[row["source"]]
            values = row["values"]
            require(set(values) == fields, "Wrong fields for source")
            require(any(k not in evidence for k in fields), "Redundant read")
            require(all(evidence.get(k, v) == v for k, v in values.items()), "Conflicting evidence")
            require(row["source"] != "receipt" or timeout["fault"] != "outage", "Offline source")
            evidence.update(values)
            spent += cost
        elif kind == "Approval withdrawn":
            evidence["policy"] = "revoked"
        elif kind == "Recovered":
            decision = row
        else:
            raise ValueError("Unsupported event")
    require(decision and decision == data["result"], "Receipt mismatch")
    require(timeout["request"] == decision["request"], "Different request IDs")
    require(spent == data["spent"] <= timeout["budget"], "Incorrect lookup budget")
    cert = decision["certificate"]
    require(cert["scope"] == data["trace"] and cert["revision"] == decision["rev"] - 1,
            "Stale or unrelated certificate")
    require(cert["observed"] == evidence == data["evidence"], "Evidence differs")
    require(cert["posting"] == decision["posting"], "Action mismatch")
    change = {"keep": 0, "retry": 1, "reverse": -1}[cert["posting"]]
    count = 0
    for receipt, policy, origin in product(("posted", "absent"), ("valid", "revoked"),
                                           ("independent", "relied")):
        world = dict(receipt=receipt, policy=policy, origin=origin)
        if any(world[k] != v for k, v in evidence.items()):
            continue
        count += 1
        balance = (int(receipt == "posted") + change) * delta
        require(balance == money(decision["net"]) == int(policy == "valid") * delta, "Unsafe net credit")
        reopen = origin == "relied" and policy == "revoked"
        require(cert["edit"] == ("reopen" if reopen else "preserve"), "Unsafe priority action")
        require(decision["edit"] == data["edit"] == ("Needs review" if reopen else "Priority"),
                "Incorrect final priority")
    require(count == cert["count"] and count > 0, "Inconsistent history count")
    return f"Consistent across {count} histories. Net {invoice['unit']} {money(decision['net']):.2f}."


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    try:
        print(check(json.loads(args.file.read_text(encoding="utf-8"))))
    except (ValueError, TypeError, IndexError, KeyError, OSError) as exc:
        parser.exit(1, f"Rejected export — {exc}\n")

