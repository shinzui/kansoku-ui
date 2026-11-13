/** The canonical request per route the fixture set is made of, shared by `fixtures` and `record`. */
export interface FixtureRequest {
  name: string
  path: string
}

const RANGE = "from=2026-07-01&to=2026-07-31"
const q = (name: string, path: string, query = ""): FixtureRequest => ({
  name,
  path: `${path}?${RANGE}${query}`,
})

export const SUCCESS_REQUESTS: readonly FixtureRequest[] = [
  q("events", "/metrics/events"),
  q("events.grouped", "/metrics/events", "&groupBy=source"),
  q("events.grouped2", "/metrics/events", "&groupBy=source,prop:plan"),
  // The period before `events.grouped`, for kinds that need a comparison.
  {
    name: "events.grouped.previous",
    path: "/metrics/events?from=2026-06-01&to=2026-07-01&groupBy=source",
  },
  q("events.hourly", "/metrics/events", "&timeGrain=hour"),
  { name: "events.quarter", path: "/metrics/events?from=2026-05-01&to=2026-07-31" },
  q("page-views", "/metrics/page-views"),
  q("page-views.grouped", "/metrics/page-views", "&groupBy=source"),
  q("acquisition", "/metrics/acquisition"),
  q("acquisition.grouped", "/metrics/acquisition", "&groupBy=source"),
  q("sessions", "/metrics/sessions"),
  q("sessions.grouped", "/metrics/sessions", "&groupBy=source"),
  q("sessions.contains-event", "/metrics/sessions", "&containsEvent=client_error"),
  q("sessions.bounce-rate", "/metrics/sessions", "&measure=bounce_rate"),
  q("sessions.bounce-rate.grouped", "/metrics/sessions", "&measure=bounce_rate&groupBy=source"),
  q("users", "/metrics/users"),
  q("users.grouped", "/metrics/users", "&groupBy=source"),
  q("users.rolling7", "/metrics/users", "&window=rolling7"),
  q("stickiness", "/metrics/stickiness"),
  q("lifecycle", "/metrics/lifecycle"),
  q("retention", "/metrics/retention", "&days=1,7,14"),
  q("retention.grouped", "/metrics/retention", "&days=1,7,14&groupBy=source"),
  // 2026-06-01 is a Monday; IR-20's weekly and monthly cohorts start on a period's first day.
  {
    name: "retention.weekly",
    path: "/metrics/retention?from=2026-06-01&to=2026-07-31&period=week&days=1,2,3,4,5,6,7",
  },
  {
    name: "retention.monthly",
    path: "/metrics/retention?from=2026-01-01&to=2026-07-31&period=month&days=1,2,3,4,5",
  },
  q("funnel", "/metrics/funnel", "&steps=signup_started,signup_completed,payment_completed"),
  q(
    "funnel.grouped",
    "/metrics/funnel",
    "&steps=signup_started,signup_completed,payment_completed&groupBy=source",
  ),
  q(
    "funnel.timing",
    "/metrics/funnel",
    "&steps=signup_started,signup_completed,payment_completed&measure=time_to_convert",
  ),
  q("funnel.totals", "/metrics/funnel", "&steps=signup_started,signup_completed&counting=totals"),
  q("paths", "/metrics/paths", "&start=signup_completed&steps=4&top=5"),
  q("paths.route", "/metrics/paths", "&by=route&start=/pricing&steps=3&top=5"),
  q("feature-adoption", "/metrics/feature-adoption"),
  q("conversion", "/metrics/conversion"),
  q("conversion.grouped", "/metrics/conversion", "&groupBy=source"),
  q("revenue", "/metrics/revenue"),
  q("revenue.grouped", "/metrics/revenue", "&groupBy=source"),
  q("organizations", "/metrics/organizations"),
  q("experiments", "/metrics/experiments", "&experiment=checkout_copy"),
  q("experiments.diagnostics", "/metrics/experiments", "&measure=diagnostics"),
  q(
    "experiments-conversion",
    "/metrics/experiments/conversion",
    "&experiment=checkout_copy&event=payment_completed",
  ),
  q(
    "experiments-funnel",
    "/metrics/experiments/funnel",
    "&experiment=checkout_copy&steps=checkout_started,payment_completed",
  ),
  q("custom", "/metrics/custom", "&events=payment_completed&aggregation=count"),
  q(
    "custom.grouped",
    "/metrics/custom",
    "&events=payment_completed&aggregation=count&groupBy=source",
  ),
]

/** One request per problem code the fixture set documents. */
export const PROBLEM_REQUESTS: readonly FixtureRequest[] = [
  { name: "invalid_date_range", path: "/metrics/events?from=2026-07-31&to=2026-07-01" },
  { name: "query_range_too_large", path: "/metrics/events?from=2024-01-01&to=2026-01-01" },
  {
    name: "metric_result_too_large",
    path: "/metrics/events?timeGrain=hour&from=2025-01-01&to=2026-01-01&groupBy=source,prop:plan",
  },
  { name: "unsupported_query_parameter", path: `/metrics/events?${RANGE}&nope=1` },
  { name: "invalid_query_parameter", path: `/metrics/events?${RANGE}&timeGrain=minute` },
  { name: "invalid_filter", path: `/metrics/events?${RANGE}&filter=notjson` },
  { name: "unclosed_observation_window", path: "/metrics/users?from=2999-01-01&to=2999-01-02" },
  {
    name: "too_many_funnel_steps",
    path: `/metrics/funnel?${RANGE}&steps=${Array.from({ length: 21 }, (_, i) => `s${i}`).join(",")}`,
  },
  { name: "invalid_retention_days", path: `/metrics/retention?${RANGE}&days=0` },
  { name: "invalid_path_options", path: `/metrics/paths?${RANGE}&start=a&top=50` },
  { name: "invalid_metric", path: `/metrics/custom?${RANGE}&events=a&aggregation=sum` },
  { name: "metric_not_found", path: `/metrics/custom?${RANGE}&metric=missing` },
  { name: "cohort_not_found", path: "/cohorts/00000000-0000-4000-8000-000000000000" },
]

export const FIXTURE_COHORTS = {
  behavioural: {
    name: "power_users",
    kind: "behavioural",
    conditions: [
      {
        did: "feature_used",
        atLeast: 3,
        withinDays: 30,
        filters: [{ dimension: "prop:feature", op: "eq", value: "export" }],
      },
      { didNot: "subscription_cancelled", withinDays: 90 },
    ],
    traits: [{ dimension: "user:plan", op: "eq", value: "pro" }],
  },
  static: { name: "q3_beta", kind: "static" },
}

const PAID_REVENUE = {
  name: "paid_revenue",
  description: "Revenue from paid plans",
  eventNames: ["payment_completed"],
  aggregation: "sum",
  aggregationProperty: "amount",
  filters: ["prop:plan:eq:pro|prop:plan:eq:enterprise"],
  groupBy: ["prop:plan"],
  timeGrain: "day",
}

export const FIXTURE_DEFINITIONS = {
  simple: PAID_REVENUE,
  ratio: {
    name: "paid_share",
    numerator: { ...PAID_REVENUE, name: "paid", groupBy: [], timeGrain: null },
    denominator: {
      name: "all",
      eventNames: ["payment_completed"],
      aggregation: "sum",
      aggregationProperty: "amount",
      filters: [],
      groupBy: [],
      timeGrain: null,
    },
  },
}
