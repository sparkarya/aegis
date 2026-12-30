CREATE TABLE `events` (
	`sid` text NOT NULL,
	`rev` integer NOT NULL,
	`effect` text,
	`record` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`sid`, `rev`)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_sid_effect_unique` ON `events` (`sid`,`effect`);--> statement-breakpoint
CREATE TABLE `orders` (
	`po` text PRIMARY KEY NOT NULL,
	`vendor` text NOT NULL,
	`cents` integer NOT NULL,
	`unit` text NOT NULL,
	`reference` text NOT NULL,
	`paid` text NOT NULL
);
