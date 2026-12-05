# Security policy

## Reporting a vulnerability

Please do **not** report a security problem in a public issue, pull request or
forum post.

Report it privately through GitHub instead: open the **Security** tab of this
repository, then **Report a vulnerability**.

No such button? Private reporting is not enabled yet: open an issue that only
asks the maintainers for a private contact, without any detail of the problem,
and send the report there.

Include, when you can:

- the version of the integration and of Gladys;
- what an attacker can do, and the steps to reproduce it;
- the log lines that help (remove tokens, passwords and addresses first).

The fix ships as a new version of the integration, and the advisory is
published once users can update.

## Supported versions

Only the latest release receives security fixes: update the integration from
Gladys before reporting a problem.

## Scope

In scope: the code of this repository and the Docker image it publishes.

The integration stores nothing in `/data`. Its only secret is the TMDB API key
or read access token, stored by Gladys in the integration configuration: the
container keeps it in memory, sends it only to `https://api.themoviedb.org`
(in the `api_key` parameter, or in an `Authorization: Bearer` header for a
token), and never writes it to the logs nor to an error message. Each user's
lists of movies and shows are stored by Gladys with their calendar account.
The container only calls TMDB (search, movies, TV shows, seasons, upcoming
movies) and the Gladys host API; it receives nothing from the network.

Out of scope: Gladys Assistant itself (see its
[security policy](https://github.com/GladysAssistant/Gladys/security/policy)),
and TMDB.
