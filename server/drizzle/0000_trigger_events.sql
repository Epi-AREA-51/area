CREATE TABLE "trigger_events" (
	"event_id" text NOT NULL,
	"workflow_id" text NOT NULL,
	CONSTRAINT "trigger_events_event_id_workflow_id_pk" PRIMARY KEY("event_id","workflow_id")
);
