# NAS Status Card

A Home Assistant Lovelace card for a NAS: a drawn front panel whose LEDs follow drive health, volume use with a 30-day trend and a "full in…" projection, per-drive temperature and SMART status, system stats and network links. Built for QNAP via the QNAP integration; any sensors of the right kind work.

| Wide | Phone | Drive problem |
| --- | --- | --- |
| ![Wide](images/wide.png) | ![Narrow](images/narrow.png) | ![Alert](images/alert.png) |

## Features

- **Front panel** drawn with one bay per drive; bay LEDs go red on a SMART problem, the power LED follows overall health.
- **Status pill.** Healthy, or the most important problem: offline, drive failing, status not good, drive hot, volume nearly full.
- **Volume.** Used of total, free space, growth over the trend window and a projection of when it fills, from recorder statistics.
- **Drives.** Temperature against your warning threshold, SMART status.
- **System.** CPU, memory, system and CPU temperature, uptime, firmware.
- **Network.** Link state and live throughput per interface.
- **Square layout** that holds four-across down to narrow columns, then stacks on phones. **GUI editor** included.

The QNAP integration ships many of these sensors disabled (drive status and temperature, volume size/used/free, CPU temperature, memory size/used, interface throughput). Enable them in the device page to fill the card.

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add `https://github.com/mycrouch/nas-status-card` with the type **Dashboard**.
3. Install **NAS Status Card** and reload your browser.

### Manual

Copy `nas-status-card.js` to `/config/www/` and add it as a dashboard resource (`/local/nas-status-card.js`, type **JavaScript module**).

## Configuration

```yaml
type: custom:nas-status-card
title: QNAP
warn_temp: 55            # drive temperature warning, °C
trend_days: 30
status: sensor.storage_status
uptime: sensor.storage_uptime
cpu: sensor.storage_cpu_usage
cpu_temp: sensor.storage_cpu_temperature
memory: sensor.storage_memory_usage
memory_size: sensor.storage_memory_size
memory_used: sensor.storage_memory_used
system_temp: sensor.storage_system_temperature
volume:
  name: Volume 1
  label: RAID · 4 × 3 TB
  percent: sensor.storage_volume_used_volume1
  size: sensor.storage_volume_size
  used: sensor.storage_used_space_volume1
  free: sensor.storage_free_space_volume1
drives:
  - name: Bay 1
    status: sensor.storage_drive_0_1_status
    temperature: sensor.storage_drive_0_1_temperature
networks:
  - name: eth0 · 2.5 GbE
    label: 192.168.10.5 · Core
    link: sensor.storage_eth0_link
    download: sensor.storage_eth0_download
    upload: sensor.storage_eth0_upload
```

Model, device name and firmware come from the device registry automatically.

## Licence

MIT
