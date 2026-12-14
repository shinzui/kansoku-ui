# Deploying kansoku-ui

kansoku-ui is a Node server (TanStack Start with Nitro's `node-server` preset). It renders the
analytics UI and is the only thing that talks to the kansoku API, so service tokens stay on the
server and never reach a browser.

**It performs no authentication.** Anyone who can reach it can read every connection it is
configured with, and can create and delete cohorts and metric definitions. Run it behind your own
gateway, which also terminates TLS and owns the public hostname.

## What it needs

- Node 22, or the container image, which includes it.
- Network access from the server to each kansoku base URL. Browsers need no route to kansoku.
- One kansoku service token per connection (`just issue-key service <account> "kansoku-ui"` in the
  kansoku repository). The server fetches on the token's behalf, so a service key is the right kind.

The build needs no configuration, and neither the package nor the image contains a connection, a
token, or a hostname. The same artifact deploys anywhere.

## Configuration

All of this is read from the environment of the running server.

| Variable                                     | Meaning                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `KANSOKU_CONNECTIONS`                        | JSON array of `{id, name, baseUrl, token}`                                |
| `KANSOKU_CONNECTIONS_FILE`                   | Path of a JSON file with the same shape, such as a mounted secret         |
| `KANSOKU_BASE_URL` + `KANSOKU_SERVICE_TOKEN` | One connection with the id `default`                                      |
| `PORT`                                       | The listening port. The image sets 3000.                                  |
| `KANSOKU_UI_PUBLIC_ORIGIN`                   | The origin browsers use, when a gateway makes it differ from what the server sees |
| `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS`            | Production HTTP idle timeout in milliseconds; default `95000`, range `1000`–`295000` inclusive |
| `KANSOKU_UI_MEIBO_*`                         | Optional: name users from a Meibo directory; see "People from a Meibo directory" |

Use one of the three connection forms. A connection `id` is lowercase letters, digits, and dashes;
a `baseUrl` is `http` or `https` with no path.

```bash
export KANSOKU_CONNECTIONS='[
  {"id":"production","name":"Production","baseUrl":"https://kansoku.internal","token":"ksk_s_..."},
  {"id":"staging","name":"Staging","baseUrl":"https://kansoku-staging.internal","token":"ksk_s_..."}
]'
```

### The public origin

Server functions refuse cross-site requests, which is the application's CSRF protection. A browser
on HTTPS sends `Sec-Fetch-Site`, and that header alone decides: `same-origin` passes and anything
else answers 403, whatever `Origin` says or this setting holds.

The origin is compared only when `Sec-Fetch-Site` is absent, as with a non-browser client or some
plain HTTP. If your gateway terminates TLS or rewrites `Host`, the server then sees a different
origin from the browser's and refuses the request, unless
`KANSOKU_UI_PUBLIC_ORIGIN=https://analytics.example.com` names the browser's origin. Set it behind a
gateway. Because browsers do not exercise it, a wrong value will not show in one; to check it, send
a server-function request with `Origin` and no `Sec-Fetch-Site`: a wrong origin answers 403.

### People from a Meibo directory

Optional, and off unless configured. When your users' analytics IDs are Shōmei subjects
(`user_` and 26 lowercase Crockford base32 characters), every place that shows such an ID can
show the person's name, avatar and teams from a Meibo directory (`mori://shinzui/meibo`):
- the Users list;
- a user's profile, which also shows their handle and directory description;
- a cohort's members;
- Explore's `user_id` filter.

People can also be found by name:
- the Users search also lists people whose name or handle starts with the text, marked
  "matched by name";
- Explore's `user_id` filter and a static cohort's member editor gain a person picker.

The Users list also gains a "Meibo team" filter, and the rail gains a **Teams** section: each of
the organization's active teams with its members' sessions, page views and active users, a daily
comparison, and a page per team with its members, daily figures, top pages and sites. Reports
gains a "Meibo team" select that narrows every tab to one team, and a profile's teams link to
their pages. The Cohorts page gains "From Meibo team…", which copies a team's members into a
static cohort named `Meibo team: <handle>`; the copy changes only when someone refreshes it
from the cohort's page. Each figure is one kansoku answer for the team's members' IDs (at most 100
members), so it is exact. Without
a directory there is no Teams section and `/teams` is not found. Any other ID is shown as before
and is never sent to Meibo. Set all five, or none:

| Variable                          | Meaning                                                                 |
| --------------------------------- | ----------------------------------------------------------------------- |
| `KANSOKU_UI_MEIBO_URL`            | Meibo's base URL, e.g. `http://meibo.personal.svc.cluster.local`        |
| `KANSOKU_UI_MEIBO_TOKEN_URL`      | The OAuth token endpoint that issues Meibo's bearer tokens              |
| `KANSOKU_UI_MEIBO_CLIENT_ID`      | A `client_credentials` client allowed the scope `meibo:read`             |
| `KANSOKU_UI_MEIBO_CLIENT_SECRET`  | Its secret; keep it in the same secret store as the connection tokens    |
| `KANSOKU_UI_MEIBO_ORGANIZATION`   | The handle of the organization whose members may be named, e.g. `tan`   |

The client's subject must be linked in Meibo (as a service) and be a member of that
organization, because Meibo serves avatars only to a linked caller sharing an organization with the
subject. Only the organization's active members are named; everyone else, including paused people,
reads as before. Some but not all of the five set is a configuration error: production answers 503
and names the missing settings. The server reads Meibo with these Meibo routes: `by-handle`,
`by-credential`, `memberships`, `{id}`, `{id}/credential`, `{id}/avatar/content`,
`teams/{id}/members?expand=true`, `principals?kind=team`, `principals?q=` (name search) and the
organization's `scope-snapshot`.
Answers are cached for a minute in each server process. If Meibo cannot be read, pages show bare IDs.
Avatars are served by this server at `/api/meibo/avatar/<principal id>`, so browsers never hold a
Meibo token.

The team filter lists at most 100 people (the rest are noted as not shown) on one unpaged page.
Kansoku's users resource takes no user-ID filter, so the server asks it once per member with that
member's ID as the search and every other filter unchanged. Name search works the same way for up
to 20 matches. It sends Meibo only the typed text: 2 to 64 characters, not an ID, with `%`, `_`
and `\` removed. Meibo matches the start of a handle or of the whole display name, so "ada" finds
Ada Lovelace but "lovelace" does not. [ADR-17](../adr/0017-people-may-be-named-from-an-optional-meibo-directory.md)
records the decision.

### Gateway connection reuse

The production server keeps an idle HTTP connection open for 95 seconds by default. Verify the
immediate gateway's upstream idle timeout and keep it lower than the server's timeout with a safety
margin: for example, gateway 90 seconds and server 95 seconds. The gateway then retires pooled
connections before the application closes them. The actual gateway timeout must be checked in your
deployment; 90 seconds is an example, not a verified Knative default.

Set `KANSOKU_UI_KEEP_ALIVE_TIMEOUT_MS` for a gateway with a longer timeout, or lower the gateway's
timeout. Supported values are decimal digits representing 1,000 through 295,000 milliseconds,
inclusive. Empty values, whitespace, signs, fractions, suffixes, and out-of-range values stop startup
with an error naming the setting. The default applies only when the variable is absent.

The value is read once at startup, so restart the server after changing it; no rebuild is needed.
The headers timeout is derived as this value plus 5,000 ms (100,000 ms by default). The request
timeout remains Node's 300,000 ms default, and Node's additional keep-alive close buffer is preserved.
These HTTP timeouts differ from TCP keepalive probes. The custom production entry is bundled into
the same `.output/server/index.mjs` used by source launches, the Nix package, and the image.

## Build and run from source

```bash
nix develop
bun install --frozen-lockfile
bun run build     # writes apps/web/.output
KANSOKU_BASE_URL=https://kansoku.internal KANSOKU_SERVICE_TOKEN=ksk_s_... PORT=3000 bun run start
```

`apps/web/.output` is self-contained: it can be copied elsewhere and run with
`node .output/server/index.mjs`, with no `node_modules`.

## The Nix package

```bash
nix build .#kansoku-ui    # or: just package
KANSOKU_BASE_URL=... KANSOKU_SERVICE_TOKEN=... PORT=3000 ./result/bin/kansoku-ui
```

`nix run .#kansoku-ui` does the same. Dependencies come only from `bun.lock` through the generated
`bun-deps.nix`, so after any dependency change regenerate it, or `nix flake check` fails:

```bash
bun2nix --lock-file bun.lock --output-file bun-deps.nix
```

## The container image

The image is built on Linux, with the same package and a separate `nodejs_22` layer, by
nix2container. It runs as uid 65532 and listens on 3000.

```bash
nix build .#dockerImage                      # or: just image
nix run .#dockerImage.copyToDockerDaemon     # or: just image-load
docker run -e KANSOKU_BASE_URL=https://kansoku.internal -e KANSOKU_SERVICE_TOKEN=ksk_s_... \
  -p 3000:3000 kansoku-ui:dev
```

The build result is a JSON description of the image, not a tarball. The other copy helpers are
`.copyToPodman`, `.copyToRegistry` (`docker://registry.example.com/kansoku-ui:1.0`), and `.copyTo`
(`oci-archive:kansoku-ui.tar`).

On macOS, the output exists only under a Linux system, so name it and let a Linux remote builder do
the work: `nix build .#packages.x86_64-linux.dockerImage`. The copy helpers are Linux programs too,
so export an archive on the builder and load that:

```bash
nix build --impure --out-link kansoku-ui-oci.tar --expr '
  let f = builtins.getFlake "git+file://'"$PWD"'";
      pkgs = f.inputs.nixpkgs.legacyPackages.x86_64-linux;
      image = f.packages.x86_64-linux.dockerImage;
  in pkgs.runCommand "kansoku-ui-oci.tar" { }
    "${image.copyTo}/bin/copy-to oci:layout:kansoku-ui:dev && tar -C layout -cf $out ."'
container image load -i kansoku-ui-oci.tar
container run --arch amd64 --rosetta -p 3000:3000 -e KANSOKU_BASE_URL=... -e KANSOKU_SERVICE_TOKEN=... kansoku-ui:dev
```

## Health

- `GET /healthz` answers `200 {"status":"ok"}`, without contacting kansoku. Use it for probes.
- With connections missing or malformed, every path, `/healthz` included, answers 503 with a plain
  text reason naming the variables. A misconfigured instance therefore fails its readiness probe
  instead of receiving traffic. The check runs once per process, so restart after fixing the
  configuration.
- An unreachable kansoku is not unhealthy for this server: the UI stays up and its footer's health
  dot reports the connection's state, polled every 30 seconds.

## What the production smoke proves

`just smoke-production` builds the server and runs parser and real HTTP socket tests. They prove
same-connection reuse after eight seconds, the default 95-second header, a runtime 120-second
override, a server-initiated idle close with a short override, invalid-configuration startup failure,
and shutdown within ten seconds with an idle pooled connection. The default and override checks also
run from a temporary copy of `.output` outside the workspace. To run just these checks after a build,
use `bun run test:server-timeouts` and `bun run test:production-timeouts`.

The smoke also starts the server and fake kansoku and checks in a browser that:

- the rail, the version footer, and a healthy connection render,
- each tab kind opens, a metric runs, and each list page loads,
- development routes are absent,
- a recognizable token never appears in any URL, header, request, or response,
- nothing the browser can download holds a token, connection loading, or test fixtures,
- the server output needs nothing from outside itself.

To smoke an already running server, such as the container, set
`PLAYWRIGHT_BASE_URL=http://localhost:3000` and run `bun run test:e2e:production`. The fake must be
reachable from that server: start it on all interfaces, `bun run fake --hostname 0.0.0.0`, and pass the
host's address as `KANSOKU_BASE_URL` with `KANSOKU_SERVICE_TOKEN=ksk_s_smoke_7f3a9c1e2b`.
