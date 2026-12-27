---
title: "hanok"
description: "My homelab as code: how a Raspberry Pi hobby became a house with two doors, and why it's set up this way."
date: "2026-10-23"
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
  - year: "2016"
    title: A Raspberry Pi
    text: "It started as an FTP server, became an ownCloud, then a small web server for the screenshots I sent from ShareX. A plain HTML portfolio ended up on it too."
    icon: i-lucide-cpu
  - year: "2017"
    title: School projects, live
    text: "They didn't have to be online, and the school couldn't ask us to pay for hosting. I put mine up anyway, up to 2020, so the examiner could try them for real. It also makes a good impression."
    icon: i-lucide-graduation-cap
  - year: "2018"
    title: A tool for my screenshots
    text: "A Go course gave us a free topic, as long as it used two or three things from the language. I wrote the thing that receives my screenshots:"
    link: { text: screenshot-hook, url: "https://github.com/noook/screenshot-hook" }
    icon: i-lucide-camera
  - year: "2019"
    title: A Discord bot
    text: "44 questions to find your MBTI type. It reached more than 500 servers."
    icon: i-lucide-bot
  - year: "2024"
    title: A second-hand mini PC
    text: "Late in the year, a used ThinkCentre arrived, to find out if I still enjoyed hosting things. It's the machine that runs everything today."
    icon: i-lucide-server
    accent: true
  - year: "2025"
    title: A fire takes the city offline
    text: "Late August: 21 days without internet, with our company's demos on the box at home."
    icon: i-lucide-flame
    trouble: true
  - year: "2026"
    title: hanok gets its first commit
    text: "23 October: the homelab, written down. That same evening, GitHub had stopped running Plouf's tests."
    icon: i-lucide-house
    accent: true
---
::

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
---
::

I installed Proxmox first, mostly to learn what Proxmox was. Then Home Assistant, which I never fully configured but had fun with, and Coolify to deploy anything that runs in Docker.

Early on, Madami moved in. It's a platform for associations, there were two of us, and we wanted hosting to cost as little as possible. It was a good candidate at the time: no clients yet, so little could go wrong, and the computer at home was free. Our dev and production setups (Nuxt, Nest and a self-hosted Supabase) both went there, and we showed it to a lot of potential customers.

Then a fire cut the internet of our whole city for 21 days, and our demos went with it. We moved everything in a hurry to a proper server, one we paid for.

For about a year and a half the box had an easy life: I didn't have much that needed it at full capacity. Then came [Plouf](/projects/plouf), its tests, and an AI agent that works for maybe half of every day. Now it's maxed out and throttling, and it's the processor that gives up first. Linux keeps count of how long something sat waiting for each resource:

::diagram-bars
---
title: Share of the time something was waiting for it
unit: "%"
bars:
  - label: CPU 13%
    value: 13
    highlight: true
  - label: disk 0.6%
    value: 0.6
  - label: RAM 0.02%
    value: 0.02
caption: "Over 29 days, read on 24 December. The CPU sat at 73 °C under a moderate load."
---
::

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
    text: Access rules are tested on the pull request.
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

It also means I want to know when something breaks before someone tells me. One Grafana watches the whole house. A project plugs into it from its own repository, with a couple of labels, and never has to touch the house's config:

::diagram-flow
---
steps:
  - label: A container
    note: says what to collect, in its labels
  - label: Grafana
    note: metrics, logs and traces, with each project's own dashboards
    accent: true
  - label: Telegram
    note: a message when something needs me
---
::

## The housemate

The busiest resident isn't a website. It's [Hermes](https://hermes-agent.nousresearch.com), an AI agent with a corner of the machine to itself. I hand it chores and code, it opens pull requests, and it reads and writes the same Obsidian notes I do, which are synced encrypted end to end. It has no key to the secrets. The model runs elsewhere, but everything it does (builds, tests, a headless browser) runs on my four cores.

It's also one more reason for writing the house down: an agent can't help with a setup it can't see.

## The noisy tenant

The other heavy user lives in the shed. CI is the robot that tests my code each time it changes, and GitHub gives private repositories 2,000 free minutes of it a month. Plouf's repository was created on 19 October. By the evening of the 23rd they were gone:

::diagram-bars
---
title: GitHub minutes used by Plouf, per day in October
unit: min
bars:
  - label: 19th
    value: 42
  - label: 20th
    value: 880
  - label: 21st
    value: 576
  - label: 22nd
    value: 409
  - label: 23rd
    value: 126
caption: "2,033 minutes in under four days. Then jobs stopped starting."
---
::

The next day the tests were running at home, on a virtual machine of their own. A CI job can do whatever it wants inside its machine, so the machine is the wall: it can reach the internet, but not my home network or my private one. It also gets half the CPU priority of the real services, so they win when both are busy.

My gaming PC can lend a hand. When it's on, jobs go there first, and if I switch it off halfway, the run starts again in the shed. The difference is hard to miss:

::hanok-race
---
slow: the shed
fast: gaming PC
jobs:
  - name: Lint and types
    slow: 195
    fast: 89
  - name: Unit tests
    slow: 216
    fast: 73
  - name: Integration tests
    slow: 433
    fast: 267
  - name: End-to-end tests
    slow: 349
    fast: 111
caption: "Median time of Plouf's successful jobs, 13 to 27 December."
---
::

## Saving the SSD

The tests were also wearing the machine out. Its SSD is a Crucial P1 of 1 TB, a cheap kind of drive (QLC) that is rated for 200 TB of writes in its whole life. When I looked in December it had taken 44.4 TB and used 14% of that life, with no errors. The worrying part was that 10.8 TB of it came from the last 29 days. At that pace it would pass its rating in about 14 months.

Proxmox counts what every virtual machine writes, so finding the culprit didn't take long:

::diagram-bars
---
title: 11.1 TB written in a month, by whom
unit: TB
bars:
  - label: CI 6.2
    value: 6.2
    highlight: true
  - label: apps 1.7
    value: 1.7
  - label: agent 0.9
    value: 0.9
  - label: rest 2.3
    value: 2.3
caption: "Read on 25 December. The rest is mostly Proxmox's own bookkeeping."
---
::

One full run of Plouf's tests wrote 15.5 GB. Each test file makes itself a fresh database by copying a template, then drops it, and dropping it makes Postgres flush everything to disk. Gigabytes of data, all thrown away minutes later. It never needed to touch the SSD, so now it lives in memory. The whole fix is one line:

```yaml
services:
  postgres:
    image: postgres:18
    options: >-
      --tmpfs /var/lib/postgresql:size=1g
```

::diagram-bars
---
title: Written to the SSD by one full test run
unit: GB
bars:
  - label: before, 15.5 GB
    value: 15.5
  - label: after, 1.8 GB
    value: 1.8
    highlight: true
---
::

The database takes about 135 MB of RAM at most, and the integration tests got faster on the way, from 218 to 178 seconds in a trial run. The fix is from 26 December, so I don't have a month of numbers after it yet. The speed tests keep their database on disk on purpose, or their measurements would change. Next on the list is the monitoring, which writes more than I expected.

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
caption: "The RAM moves over."
---
::

The first machine was set up by hand over the years. This one is described in the repo before the box is even plugged in: the guests, their sizes and their firewalls. Home Assistant, which started all this, gets a clean restart, and moving day is the real test of the whole idea.

It also gets what the old one never had. Every night, a copy of every virtual machine will leave the house:

::diagram-flow
---
steps:
  - label: tteokbokki
    note: encrypts before anything leaves
  - label: A NAS in another town
    note: keeps 7 days, 4 weeks, 3 months
    accent: true
  - label: A watchdog
    note: warns me when a night passes without news
---
::

So a dead SSD, a bad update, a theft or a fire will all have a way back. The server will be able to add backups but not delete them, so someone who took it over couldn't erase the past.

If you want to start your own, take what you like. It isn't a product you can install, since the names and the secrets are mine, but [the decisions](https://github.com/noook/hanok/tree/main/docs/adr) explain why each thing is the way it is and what I rejected, and [the conventions](https://github.com/noook/hanok/blob/main/docs/conventions.md) show how a service gets its door, its name and its monitoring.
