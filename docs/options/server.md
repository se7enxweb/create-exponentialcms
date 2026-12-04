# create-exponentialcms server

Exponential 6 in a container for development, with the GraphQL API switched on, in one command:

```sh
npx create-exponentialcms server
npx create-exponentialcms server --engine apache --port 8081 --key-public
npx create-exponentialcms server --dry-run          # print the commands, run nothing
```

| Option | Default | What it does |
|---|---|---|
| `--engine velocity\|apache` | `velocity` | the image: `ghcr.io/se7enxweb/exponential:edge-velocity` (Velocity) or `:edge` (Apache with PHP-FPM) |
| `--image IMAGE` | | another image, for example a fixed release tag `6.0.15-velocity` |
| `--name NAME` | `exponential-dev` | the container; its volumes are `<name>-var`, `<name>-override`, `<name>-siteaccess` |
| `--port PORT` | `8080` | the port, on 127.0.0.1 only |
| `--admin-email EMAIL` | `admin@example.com` | the administrator's e-mail (`EXP_ADMIN_EMAIL`) |
| `--siteaccess NAME` | `site` | the public siteaccess the API answers in |
| `--origin URL` | `http://localhost:5173` | a front end allowed to call the API from a browser (CORS); repeat or comma-separate |
| `--key-public` | | also a public read key (`VITE_EXPONENTIAL_PUBLIC_KEY`), owned by `frontend-reader`, a user in the anonymous users' group; Exponential 6.0.15+ |
| `--admin-key` | | also a read key of the administrator for `--codegen` (`EXPONENTIAL_API_KEY`; never in the browser or git) |
| `--runtime docker\|podman` | `docker` | |
| `--timeout SECONDS` | `600` | how long to wait for the first start |
| `--dry-run` | | print the commands |

Steps: `docker run` (or `docker start` of an existing container of that name; it is never removed), wait for the
health check, on Apache images built before the container fix switch `CGIPassAuth` on (so the `Authorization`
header reaches PHP), `exp:graphql:enable --siteaccess=site --origin=http://localhost:5173 --apply` (plus the keys),
a test query, one restart if the API does not answer yet (Velocity keeps its settings until a restart), and the
lines for `.env.local`.

**The administrator's password is never printed.** The image generates it on the first start and writes it to
`var/log/initial-admin-password` in the container (readable by its web server user):

```sh
docker exec exponential-dev cat var/log/initial-admin-password
```

The administration is on http://localhost:8080/admin, user `admin`.

## Without Node

```sh
docker run -d --name exponential-dev -p 127.0.0.1:8080:8080 \
  -v exponential-dev-var:/var/www/exponential/var \
  -v exponential-dev-override:/var/www/exponential/settings/override \
  -v exponential-dev-siteaccess:/var/www/exponential/settings/siteaccess \
  -e EXP_DB=sqlite -e EXP_ADMIN_EMAIL=admin@example.com -e EXP_SITE_URL=localhost:8080 \
  ghcr.io/se7enxweb/exponential:edge-velocity
docker ps                       # wait until the STATUS says (healthy): a minute or two
docker exec exponential-dev php bin/php/console exp:graphql:enable --siteaccess=site --origin=http://localhost:5173 --apply
docker restart exponential-dev  # Velocity reads the new settings on its start
```

## Stop, start, start over

```sh
docker stop exponential-dev && docker start exponential-dev      # the data stays
docker rm -f exponential-dev                                      # the container goes, the volumes stay
docker volume rm exponential-dev-var exponential-dev-override exponential-dev-siteaccess   # the data goes
```

The container is for development: SQLite, one container, port on 127.0.0.1. For production see the containers page
of the Exponential documentation (fixed tags, a database server, secrets).
