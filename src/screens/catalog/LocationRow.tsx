import { memo, type ReactNode } from "react";
import { Cross2Icon, PlusIcon } from "@radix-ui/react-icons";
import { Badge, Button, CodeChip, IconButton, Tip } from "../../ui";
import type { SurfsharkLocation } from "../../types";

export interface LocationRowLabels {
  staticBadge: string;
  load: string;
  create: string;
  createTip: string;
  deleteServer: string;
}

interface Props {
  loc: SurfsharkLocation;
  /** Timezone tag text (already localised), e.g. "UTC+7 • Asia/Ho_Chi_Minh". */
  tzBadge: string;
  /** Replaces the plain sub line prefix (used by the Recommended strip). */
  note?: ReactNode;
  /** Visually the one primary action of the screen (the best pick). */
  primary?: boolean;
  creating: boolean;
  labels: LocationRowLabels;
  onCreate: (loc: SurfsharkLocation) => void;
  onDelete: (loc: SurfsharkLocation) => void;
}

function loadLevel(load: number): "low" | "med" | "high" {
  return load > 70 ? "high" : load > 40 ? "med" : "low";
}

/** One server: country chip, city, load meter, timezone tag, one create action. */
export const LocationRow = memo(function LocationRow({
  loc,
  tzBadge,
  note,
  primary,
  creating,
  labels,
  onCreate,
  onDelete,
}: Props) {
  const level = loadLevel(loc.load);
  const pct = Math.max(0, Math.min(100, loc.load));
  const isCustom = loc.region === "Custom";
  const provTag = `[${loc.provider.toUpperCase()}] ${loc.connectionName}`;
  return (
    <li className="cat-row">
      <CodeChip code={loc.countryCode} title={loc.country} />
      <div className="cat-row-info">
        <div className="cat-row-title">
          <span className="cat-row-name" title={`${loc.country} • ${loc.location}`}>
            {loc.country} <span className="cat-row-sep">•</span> <strong>{loc.location}</strong>
          </span>
          {loc.locationType === "static" ? (
            <Badge tone="accent" mono>
              {labels.staticBadge}
            </Badge>
          ) : null}
        </div>
        <div className="cat-row-sub">
          {note ? <span className="cat-row-note">{note}</span> : null}
          <span className="cat-row-conn is-mono" title={provTag}>
            {provTag}
          </span>
          {!note ? (
            <Badge mono title={tzBadge}>
              {tzBadge}
            </Badge>
          ) : null}
        </div>
      </div>
      <span
        className={`cat-load is-${level}`}
        role="meter"
        aria-label={labels.load}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        title={`${labels.load}: ${loc.load}%`}
      >
        <span className="cat-load-track" aria-hidden="true">
          <span className="cat-load-fill" style={{ width: `${pct}%` }} />
        </span>
        <span className="cat-load-num">{loc.load}%</span>
      </span>
      <div className="cat-row-actions">
        {isCustom ? (
          <IconButton
            variant="danger-ghost"
            label={labels.deleteServer}
            icon={<Cross2Icon />}
            onClick={() => onDelete(loc)}
          />
        ) : null}
        <Tip content={labels.createTip}>
          <Button
            variant={primary ? "primary" : "secondary"}
            size="sm"
            icon={<PlusIcon />}
            loading={creating}
            onClick={() => onCreate(loc)}
          >
            {labels.create}
          </Button>
        </Tip>
      </div>
    </li>
  );
});
