---
okf_version: "0.2"
---

# Files

- [profile.dhall](profile.dhall)

# Bug Report

- [The server closes idle keep-alive connections after 5 seconds, so a gateway can reuse one and answer 502](1-the-server-closes-idle-keep-alive-connections-after-5-seconds-so-a-gateway-can-reuse-one-and-answer-502.md) - The production server keeps Node's default 5-second keep-alive timeout, shorter than the idle timeout of the reverse proxy in front of it, so the proxy occasionally sends a request on a connection the server has just closed and the browser gets a 502.
- [The Overview bounce rate averages daily rates, counting days without sessions as zero](2-the-overview-bounce-rate-averages-daily-rates-counting-days-without-sessions-as-zero.md) - The Overview's Bounce rate tile shows the unweighted mean of 30 daily bounce rates, including the 0 kansoku answers for days with no sessions, so it reads 29.8% where the Reports page and kansoku's own period answer give 65.4%.

