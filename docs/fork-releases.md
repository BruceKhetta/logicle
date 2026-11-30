# Fork CI and image releases

## Tests

Basic CI runs on branch pushes, manual dispatch, and application releases.
It checks provider mocks, TypeScript types, the frontend bundle budget, unit
coverage, and Docker smoke and integration tests with SQLite and PostgreSQL.
The separate manual live-provider workflow requires provider credentials.

## Publish an application release

Push a new stable fork tag in the form `nh-vX.Y.Z` on a commit in the default
branch's history. The **Release fork image** workflow validates the tag and
runs CI against that commit. After CI passes, it publishes
an image for `linux/amd64` and `linux/arm64`. For the first release, the Git
tag `nh-v1.0.0` produces `ghcr.io/brucekhetta/logicle:nh-v1.0.0` with
`APP_VERSION=1.0.0`.

After the image is published, the workflow creates a GitHub Release for
the Git tag and records the immutable image digest in the release notes.

## Promote an image to latest

Run **Promote fork image to latest (manual)** with the published image
tag, for example `nh-v1.0.0`, to update the GHCR `latest` tag.

## MCP file analyzer: manual, versioned releases

**Build and publish MCP file analyzer** runs only through `workflow_dispatch`.
It builds the local sources with `packages/file-analyzer/Dockerfile` for
`linux/amd64` and `linux/arm64` and publishes to the same
`ghcr.io/brucekhetta/logicle` package as the application. No separate repository
or package is created.

A manual release publishes only `mcp-file-analyzer-<version>`, for example
`mcp-file-analyzer-1.0.0`. It does not publish commit tags, application tags, or
`latest`. Neither ordinary pushes nor application releases invoke this workflow.
There is no automatic fallback build when the required image is unavailable.
Existing registry images are not deleted by this change.

### Ordinary CI and application releases

Push CI still checks analyzer source as part of the normal unit tests. It does
not repeat the analyzer's dedicated multi-platform build and packaging tests or
push analyzer images. Its registry permissions are read-only.

Before building the application, the Docker job reads `FILE_ANALYZER_IMAGE` from
the checked-out app Dockerfile, resolves that released version to its registry
manifest digest, and passes the digest into the app build and smoke tests. The
reusable CI exports this reference as `file_analyzer_image`; the application
release uses that same digest. The release validation caller needs only
`packages: read`; the final application publication job retains its own write
permission for publishing the application.

If the configured version is missing or unreadable, CI fails with instructions
to publish it manually and check GHCR access. It never publishes on behalf of
a normal CI run. Workflow policy tests guard against reintroducing an automatic
call to the analyzer publisher.

### Publishing or upgrading the analyzer

1. Make the manual workflow available on the default branch.
2. Open **Actions → Build and publish MCP file analyzer → Run workflow**.
3. Select the source branch and set the component version, initially `1.0.0`.
4. After publication succeeds, set the app Dockerfile's `FILE_ANALYZER_IMAGE`
   default to the released version (or its digest). The initial default already
   selects `ghcr.io/brucekhetta/logicle:mcp-file-analyzer-1.0.0`.
5. Run ordinary app CI/release using that published dependency.

For changes to the analyzer, choose a new component version, publish it manually,
and explicitly update the Dockerfile pin when the app should adopt it. A source
change alone does not upgrade the MCP runtime imported into the application.
A manual rerun of an existing version may reassign its tag; use a new version
for changed contents. CI and app release builds preserve the exact digest they
resolved and tested in that execution.

The manual workflow validates tags, runtime packaging, TypeScript and focused
analyzer tests before building. Native image checks run for each target platform
before publication. Only `BruceKhetta/logicle` may publish; authentication uses
the existing `GITHUB_TOKEN`. Component publication creates no Git tag or GitHub
Release and does not deploy anything. GHCR read access or public package
visibility is needed for pulls from other machines.

The main Dockerfile retains its original analyzer stage/import structure and
imports the launcher plus its separate Node runtime folder. The backend's
internal file-analysis worker is unchanged.

See [file analyzer source and tool contract](../packages/file-analyzer/README.md)
for supported formats and the [dedicated Dockerfile](../packages/file-analyzer/Dockerfile).
