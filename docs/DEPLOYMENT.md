# Continuous deployment to Azion

`.github/workflows/deploy.yml` deploys **State, then Web** on every push to `main`,
including merges. It also supports **Run workflow** on `main`. It does not deploy
pull requests or execute production credentials in fork workflows.

Protect `main` if changes must arrive only through reviewed pull requests: a
direct push also triggers deployment. The workflow does not change repository
branch-protection settings.

## One-time setup

1. Provision both API v4 stacks **through `azion deploy --local --debug`** as described in [PERSISTENCE.md](PERSISTENCE.md)
   and the [README topology](../README.md#topology-and-data-flow).
2. Preserve the native State Function ID, its `DashboardObject` class export and
   `OBG_KD_DASHBOARD_ID`. Never recreate the Function to publish new code.
3. Commit the CLI-updated `apps/durable/azion/azion.json` after the first State
   deploy. It must identify its existing Application, Workload, Deployment,
   Function/Instance and request rule. The checked-in bootstrap starts with zero
   IDs; **CI refuses to deploy that unprovisioned target**. Ensure
   `apps/web/azion/azion.json` points to the existing Web Application,
   Workload, Deployment, Function/Instance, connector, cache setting and rules.
   Those resource IDs are deployment metadata, not credentials. Do not commit
   secrets in that file or in `args.json`.
4. Configure runtime variables/secrets in Azion, using
   `apps/web/.env.example` and `apps/durable/.env.example`. The workflow deploys
   code; it **does not create, replace or rotate runtime secrets**.
5. In GitHub, open **Settings → Environments → New environment**, create
   **`production`**, restrict its deployment branches to `main`, and configure
   the entries below. Required reviewers are optional; enabling them makes each
   deployment wait for approval rather than fully automatic.

### Secrets

| Secret | Purpose |
| --- | --- |
| `AZION_PERSONAL_TOKEN` | Existing repository secret: Azion management token authorized to update the two services, upload Web assets and manage the existing linked Web resources |
| `OBG_KD_API_KEY` | Match the Web runtime key; used only by deployment preflight and authenticated Web smoke tests |
| `OBG_KD_DO_API_KEY` | Match the State runtime key; used only by preflight and authenticated State smoke tests |

The workflow maps `secrets.AZION_PERSONAL_TOKEN` to the internal environment
variable `OBG_KD_AZION_DEPLOY_TOKEN` in preflight/publication steps. Keep the
repository secret's existing name; no duplicate secret is needed. Configure the
application API-key secrets in `production` (or at repository level).

The two application API keys grant read/write access, not read-only access.
Use different Web and State keys. The management token is a **CI credential**:
never configure it as an application runtime variable or send it to devices.

Google client secrets, encryption keys and consumption-provider credentials
remain in Azion; they are not required by the GitHub workflow. Tokens already
encrypted in the DO are retained across releases.

### Environment variables

| Variable | Value |
| --- | --- |
| `OBG_KD_DO_URL` | `https://gtmgfrojoqq.map.azionedge.net` — deployed State HTTPS origin, without trailing slash |
| `OBG_KD_PUBLIC_ORIGIN` | Exact Web HTTPS origin matching the linked Workload, e.g. `https://obg-kindle-dashboard.azion.app` |

`scripts/.env.example` documents the same inputs. `scripts/deploy.mjs` does not
automatically load dotenv files. Do not paste real values into issues or logs.

Reuse this State origin for `OBG_KD_DO_URL` in the Web server runtime and GitHub
Actions variables. Its linked resource identities are recorded in
`apps/durable/azion/azion.json`; preserve that CLI-generated file across releases.

## Release pipeline

1. Check out the triggering commit with read-only repository permissions and no
   persisted checkout credentials.
2. Install the `packageManager`-specified pnpm and Node.js 22.
3. Fail closed if configuration is missing, linked State/Web resource IDs are
   unset, identities overlap, origins disagree with the linked Workloads, or keys
   are identical.
4. Install dependencies with the frozen lockfile; run unit/contract tests,
   typecheck and Kindle shell syntax checks. Do not pre-build either service.
5. Install Azion CLI **4.29.0**, verifying the release archive against its pinned
   SHA-256. GitHub Actions are pinned to immutable commit SHAs.
6. From `apps/durable`, run **`azion deploy --local --debug --auto --no-prompt`**
   against its linked State stack. The CLI owns the complete native build and
   deployment; preserve existing identities, particularly the State Function ID.
   Its native-entry build guard rejects missing `DashboardObject`/default exports
   or a lost `azion:durable_objects` import before the CLI can upload code.
7. Probe State: anonymous `/servers` must return 401; authenticated access must
   return a private/no-store JSON array through the native DO binding. This probe
   reads data only and does not write telemetry or start provider synchronization.
8. Build and deploy Web with **`azion deploy --local --debug`**, plus `--auto` and
   `--no-prompt` for unattended CI. It uses the checked-in linked IDs and owns
   the complete Next.js/OpenNext build, packaging and upload of new static assets.
   There is no separate State/Web build step and no build-skipping flag.
9. Run local E2E tests using the `.next` output produced by the CLI. The E2E
   tests use isolated credentials and a DO test double, not production telemetry.
10. Probe Web: anonymous manifest access must return 401; the authenticated
    manifest must be non-degraded and its first slide must be a private/no-store
    800 × 600 PNG. The manifest read also initializes an absent DO alarm.

Do not add `--skip-build` or `--skip-framework-build`. The requested deployment
policy is a full CLI-owned build on every release, always with `--local --debug`.
State uses the native TypeScript preset; Web uses OpenNext. Both follow the same
CLI-owned build/deploy policy. `pnpm build` is for local validation only: State's
build script also calls `azion build`, not a standalone bundler.

For repeatable local CLI integration checks, run `pnpm test:azion`. This exercises
State's actual `azion link` and `azion build` without publishing or loading project
secrets. It is distinct from unit tests and does not prove native DO/alarm behavior.

Smoke tests retry transient propagation/network failures up to 18 times with
five-second waits and ten-second request timeouts, within a five-minute step
limit. Invalid authenticated credentials fail immediately. Probe output includes
only controlled status/validation messages, never response bodies, API keys,
provider payloads or calendar contents. The checks verify reachable endpoints;
they do not prove every edge location has switched to the new code.

## Concurrency, failure and recovery

- A fixed concurrency group prevents simultaneous production releases.
  `cancel-in-progress: false` lets an active State → Web release finish.
  GitHub keeps only one pending run per group: newer pushes can supersede older
  pending runs. This deploys the latest queued commit, not every intermediate
  commit when merges arrive faster than deployments.
- Failed preflight/unit/type/shell checks or State CLI build prevent both deployments.
  A failed State deploy/probe prevents Web publication. The CLI builds Web during
  its deploy, so a Web build failure can happen **after State has been updated**.
  Local E2E runs after Web publication; it detects failures but does not gate the
  already completed publication. E2E or live probe failures mark the workflow failed.
- **This is not an atomic two-service release.** State may already be updated if
  Web fails later. Keep HTTP/data contracts backwards compatible and inspect the
  failed stage before retrying. There is no automatic rollback, resource deletion
  or DO reset.
- Runtime/provider outages and revoked Google authorization still require
  operational monitoring; a healthy manifest is not proof Google has connected.
- The CLI profile containing the management token stays on the ephemeral runner.
  No deployment bundles, `.env` files, credentials or raw API responses are
  uploaded as GitHub artifacts, and the workflow commits no generated metadata.
- Resource-topology changes require reviewing the Azion configs and synchronizing
  linked IDs before deployment. This workflow is for updating existing stacks.

After adding the workflow, merge it into `main` or run it manually from `main`.
Its first real execution still needs validation in GitHub/Azion; local unit tests
use mocked probes, CLI integration checks build real artifacts, and neither
publishes a Function or validates native alarm delivery.

References:
- https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/control-deployments
- https://www.azion.com/en/documentation/devtools/cli/deploy.md
- https://www.azion.com/en/documentation/devtools/cli/resources/function.md
