---
title: "hanok"
description: "My homelab as code: how a Raspberry Pi hobby became a house with two doors, and why it's set up this way."
date: "2026-12-27"
tags:
  - homelab
  - docker
  - tailscale
  - traefik
  - cloudflare
type: code
status: "in use"
# image: "/images/projects/hanok/cover-light.png"
# imageDark: "/images/projects/hanok/cover-dark.png"
draft: true
---

I've been hosting things at home since 2016. None of it was planned: every new idea needed somewhere to run, and the nearest computer was mine.

::hanok-timeline
---
stops:
  - when: "2016"
    title: A Raspberry Pi
    note: An FTP server, then an ownCloud.
    icon: i-lucide-cpu
  - when: "2017 to 2020"
    title: School projects, live
    note: So the examiner could try them.
    icon: i-lucide-graduation-cap
  - when: "December 2018"
    title: My screenshots get their own tool
    note: screenshot-hook, written in Go, feeding a small web server.
    icon: i-lucide-camera
  - when: "2019"
    title: A Discord bot
    note: 44 questions to find your MBTI type. It reached 500+ servers.
    icon: i-lucide-bot
  - when: "Late 2024"
    title: A second-hand mini PC
    note: The ThinkCentre that still runs everything.
    icon: i-lucide-server
    accent: true
  - when: "August 2025"
    title: A fire takes the city offline
    note: 21 days without internet.
    icon: i-lucide-flame
    trouble: true
  - when: "October 2026"
    title: hanok gets its first commit
    note: The homelab, written down.
    icon: i-lucide-house
    accent: true
---
::

There was a plain HTML portfolio in there too. The screenshot tool, [screenshot-hook](https://github.com/noook/screenshot-hook), started as a project for a Go course: free topic, as long as it used two or three things from the language. The school projects didn't have to be online at all. I put them there anyway so the examiner could try them for real, which also makes a good impression.

hanok is where that hobby lives today. A *hanok* (한옥) is a traditional Korean house, and this one is a repo: the config of my homelab, written down so I can rebuild it, and public so friends can borrow from it. It's at [noook/hanok](https://github.com/noook/hanok).

## Moving back in

In late 2024 I wanted to host things again and play a bit, and a friend had just shown me Home Assistant. I had no idea how big a machine I needed, so I didn't spend much: a used ThinkCentre M900 Tiny, a small office computer, to find out whether self-hosting was for me.

::hanok-upgrade
---
name: ThinkCentre M900 Tiny
price: second-hand, about 70 €
rows:
  - label: RAM
    before: 8 GB
    after: 32 GB
  - label: Disk
    before: SATA 256 GB
    after: NVMe 1 TB
gauge:
  label: CPU
  text: "4 cores. Maxed out, and throttling."
caption: "Plouf, the CI and an AI agent all share them."
---
::

I installed Proxmox first, mostly to learn what Proxmox was. Then Home Assistant, which I never fully configured but had fun with, and Coolify to deploy anything that runs in Docker.

Early on, Madami moved in. It's a platform for associations, there were two of us, and we wanted hosting to cost as little as possible. It was a good candidate at the time: no clients yet, so little could go wrong, and the computer at home was free. Our dev and production setups (Nuxt, Nest and a self-hosted Supabase) both went there, and we showed it to a lot of potential customers.

Then a fire cut the internet of our whole city for 21 days, and our demos went with it. We moved everything in a hurry to a proper server, one we paid for.

It took about a year and a half for the experiment to really pay off. Today the little box runs [Plouf](/projects/plouf), the tests of my private projects, and an AI agent that works for maybe half of every day. It's maxed out.

## Building the house

The homelab stayed and kept growing. By October 2026 every service was a folder on that one machine and nowhere else. I couldn't review a change or rebuild from it, and the AI agents that help me couldn't see any of it. I know my way around Unix, but I never properly learned to set up a server, permissions especially. What was missing was structure, and walls between the things living there.

I had seen a self-hoster I follow try three ways of doing this, each for a few months: compose files in a repo, NixOS, and Kubernetes. The last two meant rebuilding everything and learning a new system, for one machine. So I stayed with Docker Compose, which I already ran.

Each service got its own folder in the repo, and its own room in the house. There are two ways in. Try the doors:

::hanok-house
---
visitors:
  - id: stranger
    label: A stranger
    icon: i-lucide-user-round
    line: "Comes in by the front door and can use the public things, like Plouf. The rest is locked."
    opens: [plouf]
  - id: household
    label: Household
    icon: i-lucide-users-round
    line: "Signs in with a passkey, and the workout tracker opens too."
    opens: [plouf, gym, signin]
  - id: me
    label: Me
    icon: i-lucide-key-round
    line: "Every room. My devices are on a private network that reaches the side door."
    opens: [plouf, gym, signin, ntfy, grafana, notes, map]
  - id: ci
    label: A CI job
    icon: i-lucide-hammer
    line: "Stays in the shed. It can reach the internet, never the house."
    opens: [shed]
front:
  title: Front door
  note: Cloudflare + Traefik
side:
  title: Side door
  note: Tailscale
rooms:
  - id: plouf
    name: Plouf
    note: swim results
    icon: i-lucide-waves
    door: front
  - id: gym
    name: openGym
    note: workouts
    icon: i-lucide-dumbbell
    door: front
  - id: signin
    name: Pocket ID
    note: passkey sign-in
    icon: i-lucide-fingerprint
    door: front
  - id: ntfy
    name: ntfy
    note: notifications
    icon: i-lucide-bell
    door: front
  - id: grafana
    name: Grafana
    note: dashboards
    icon: i-lucide-chart-line
    door: side
  - id: notes
    name: Notes
    note: Obsidian sync
    icon: i-lucide-notebook-pen
    door: side
  - id: map
    name: Homelable
    note: a map of it all
    icon: i-lucide-map
    door: side
shed:
  id: shed
  title: The shed (a separate VM)
  note: runs the tests of my private repos
---
::

The front door has no open port on my router. A small connector at home dials out to Cloudflare, requests come back down that tunnel, and Traefik reads the labels on each container to know where to send them. Publishing a new app is a few lines in its compose file, and a couple more get it watched:

```yaml
labels:
  traefik.enable: "true"
  traefik.http.routers.myapp.rule: Host(`myapp.nook.sh`)
  observability.scrape: "true"
  observability.port: "3000"
```

The side door is for things with no reason to be on the internet. Each one gets a tiny Tailscale container next to it, with its own name and a real HTTPS certificate, so Grafana is simply called `grafana` on my network. My own apps, like [Plouf](/projects/plouf), stay in their own repos and plug into what the house provides.

Changing something in the house goes like this:

::diagram-steps
---
title: From idea to running
steps:
  - actor: a branch
    text: The change is a pull request, mine or an agent's.
  - actor: checks
    text: Access rules are tested before they can be merged.
    note: image updates arrive the same way, opened by Renovate
  - actor: me
    text: I merge it.
  - actor: the house
    text: I pull the repo and run one script.
    note: secrets are in the repo too, encrypted with SOPS and age
---
::

Deploying is still manual, and a few older pieces, like the reverse proxy, are waiting to be moved in.

## Then the family joined

The side door turned out to be useful to more people than me. My family is on the same private network now, and each household only reaches what is meant for it.

It didn't go smoothly. Many internet boxes hand out the same addresses, and theirs and mine did.

::hanok-clash
---
before:
  button: Before
  mine: "same addresses"
  theirs: "same addresses"
  line: "To Tailscale it was one network, so traffic for their place ended up at mine."
after:
  button: After
  mine: "192.168.93.x"
  theirs: "192.168.77.x"
  line: "Each home has its own range, and the parcel arrives."
---
::

With other people relying on it, a typo in the access rules isn't only my problem anymore. So the rules are a file in the repo like everything else: a pull request tests them, and merging applies them.

It also means I want to know when something breaks before someone tells me. One Grafana watches the whole house, collects every container's logs, and messages me on Telegram when something needs me.

## The housemate

The busiest resident isn't a website. It's [Hermes](https://hermes-agent.nousresearch.com), an AI agent with a corner of the machine to itself. I hand it chores and code, it opens pull requests, and it reads and writes the same Obsidian notes I do. The model runs elsewhere, but everything it does (builds, tests, a headless browser) runs on my four cores.

It's also one more reason for writing the house down: an agent can't help with a setup it can't see.

## The noisy tenant

The other heavy user lives in the shed. CI is the robot that tests my code each time it changes. GitHub gives private repos 2,000 free minutes a month, and in October Plouf used them all, so those jobs now run at home. When my gaming PC is on, it lends a hand and goes much faster.

A CI job can do whatever it wants inside its machine, which is why it gets a machine of its own. It was also rough on the SSD: one full run of Plouf's tests wrote about 15 GB, nearly all of it a test database thrown away minutes later. Moving that database to memory fixed it.

::diagram-bars
---
title: Written to the SSD by one full test run
unit: GB
bars:
  - label: on disk, 15.5 GB
    value: 15.5
  - label: in memory, 1.8 GB
    value: 1.8
    highlight: true
---
::

## Next, moving house

So the ThinkCentre is retiring. It's called tartiflette, and its replacement, a Minisforum NAB9S, is tteokbokki, after the spicy rice cakes.

::hanok-upgrade
---
name: tartiflette → tteokbokki
rows:
  - label: CPU
    before: 4 cores
    after: 14 cores
  - label: Setup
    before: by hand
    after: from git
  - label: Backup
    before: none
    after: nightly
  - label: Doors
    before: as clicked
    after: shut by default
caption: "The RAM moves over. The backups go to a NAS in another town."
---
::

The first machine was set up by hand over the years. This one is described in the repo before the box is even plugged in: the guests, their sizes and their firewalls. Home Assistant, which started all this, gets a clean restart, and moving day is the real test of the whole idea.

If you want to start your own, take what you like. It isn't a product you can install, since the names and the secrets are mine, but [the decisions](https://github.com/noook/hanok/tree/main/docs/adr) explain why each thing is the way it is and what I rejected, and [the conventions](https://github.com/noook/hanok/blob/main/docs/conventions.md) show how a service gets its door, its name and its monitoring.
