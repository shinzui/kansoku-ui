import { todayUtc, type VersionedEventSchema } from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"
import { overviewRange } from "@/features/overview/queries"
import { KeyEventControl } from "@/features/reports/key-events/key-event-control"
import { useConnection } from "@/lib/connection"
import { links } from "@/lib/links"
import { schemaCatalogQuery } from "@/lib/queries"

import { propertyDimensionStatus, type PropertyStatus, STATUS_REASON } from "./dimensions"

function constraintsOf(property: VersionedEventSchema["properties"][number]): string {
  const parts = [
    property.pattern ? `pattern ${property.pattern}` : null,
    property.minimum == null ? null : `minimum ${property.minimum}`,
    property.multipleOf == null ? null : `multiple of ${property.multipleOf}`,
    property.minLength == null ? null : `min length ${property.minLength}`,
  ]
  return parts.filter(Boolean).join(", ")
}

const STATUS_VARIANT: Record<PropertyStatus, "default" | "secondary" | "outline"> = {
  usable: "default",
  incompatible: "secondary",
  "non-scalar": "outline",
}

function VersionSection({ version }: { version: VersionedEventSchema }) {
  return (
    <section
      className="flex flex-col gap-1"
      data-testid={`version-${version.version}`}
      aria-labelledby={`version-${version.version}-heading`}
    >
      <h3 id={`version-${version.version}-heading`} className="text-sm font-medium">
        Version {version.version}
      </h3>
      <p className="text-sm text-muted-foreground">{version.note}</p>
      {version.properties.length === 0 ? (
        <p className="text-sm text-muted-foreground">No properties.</p>
      ) : (
        <Table aria-label={`Version ${version.version} properties`}>
          <TableHeader>
            <TableHead isRowHeader>Property</TableHead>
            <TableHead>Type</TableHead>
            <TableHead>Required</TableHead>
            <TableHead>Constraints</TableHead>
            <TableHead>Description</TableHead>
          </TableHeader>
          <TableBody>
            {version.properties.map((property) => (
              <TableRow key={property.name} id={property.name}>
                <TableCell>{property.name}</TableCell>
                <TableCell>{property.type}</TableCell>
                <TableCell>{property.required ? "required" : "optional"}</TableCell>
                <TableCell>{constraintsOf(property)}</TableCell>
                <TableCell className="max-w-96 whitespace-normal">
                  {property.description ?? ""}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  )
}

export function EventDetail({ name }: { name: string }) {
  const { active } = useConnection()
  const { data: catalog } = useSuspenseQuery(schemaCatalogQuery(active.id))
  const open = useOpenInExplorer()
  const event = catalog.events[name]
  const statuses = useMemo(() => (event ? propertyDimensionStatus(event) : {}), [event])

  if (!event) {
    return (
      <div className="flex flex-col items-start gap-2 p-4" data-testid="event-not-found">
        <h1 className="text-lg font-semibold">No such event</h1>
        <p className="text-sm text-muted-foreground">
          {name} is not in this connection&apos;s event catalog.
        </p>
        <Link {...links.events()} className="text-sm underline underline-offset-2">
          Back to the event catalog
        </Link>
      </div>
    )
  }

  const explore = (kind: "line" | "stat") => {
    const { current } = overviewRange(todayUtc())
    open(
      {
        route: "events",
        ...current,
        timeGrain: "day",
        filters: [{ terms: [{ dimension: "event_name", op: "eq", value: name }] }],
      },
      kind,
      name,
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold">{name}</h1>
          <p className="text-xs text-muted-foreground" data-testid="identifier-kinds">
            Identifiers: {catalog.identifierKinds.join(", ")}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onPress={() => explore("line")}>
            Explore this event
          </Button>
          <Button size="sm" variant="outline" onPress={() => explore("stat")}>
            Count this event
          </Button>
        </div>
      </header>
      <KeyEventControl event={name} />
      {[...event.versions].toReversed().map((version) => (
        <VersionSection key={version.version} version={version} />
      ))}
      <section className="flex flex-col gap-1" aria-labelledby="dimensions-heading">
        <h2 id="dimensions-heading" className="text-sm font-medium">
          Dimensions
        </h2>
        {Object.keys(statuses).length === 0 ? (
          <p className="text-sm text-muted-foreground">This event declares no properties.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {Object.entries(statuses).map(([property, status]) => (
              <li
                key={property}
                className="flex items-center gap-2 text-sm"
                data-testid={`dimension-${property}`}
              >
                <span>prop:{property}</span>
                <Badge variant={STATUS_VARIANT[status]}>{status}</Badge>
                <span className="text-xs text-muted-foreground">{STATUS_REASON[status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
