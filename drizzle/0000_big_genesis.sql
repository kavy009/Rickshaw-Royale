CREATE TABLE `racers` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text,
	`name` text,
	`paint` integer,
	`seen` integer,
	`state` text,
	`finish` integer
);
--> statement-breakpoint
CREATE INDEX `by_room` ON `racers` (`code`);--> statement-breakpoint
CREATE INDEX `active` ON `racers` (`seen`);--> statement-breakpoint
CREATE TABLE `records` (
	`id` text PRIMARY KEY NOT NULL,
	`map` integer,
	`mode` integer,
	`name` text,
	`score` integer
);
--> statement-breakpoint
CREATE INDEX `rank` ON `records` (`map`,`mode`,`score`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`code` text PRIMARY KEY NOT NULL,
	`map` integer,
	`mode` integer,
	`start` integer,
	`created` integer,
	`quick` integer
);
