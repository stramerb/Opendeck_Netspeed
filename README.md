# OpenDeck Net Speed

A tiny network speed plugin for [OpenDeck](https://github.com/nekename/OpenDeck) (should also work with the Elgato Stream Deck software). Shows your current **download and/or upload speed** on a key. The values are read straight from **Windows** – no HWiNFO, no extra tools, no API key.

![Preview](docs/preview.png)

## Features

- Show **download only**, **upload only**, or **both** on one key
- Reads Windows network counters directly (`Get-NetAdapterStatistics` via PowerShell)
- **Automatic unit switching**: `B/s → KB/s → MB/s → GB/s` as soon as the value reaches 1000
- Bytes (`MB/s`) or bits (`Mbit/s`), and a choice between 1000 or 1024 as the step
- Pick an adapter (e.g. Ethernet or Wi-Fi) or let it sum up all physical adapters automatically
- Custom colors for download, upload and background, arrows on/off
- Optional: press the key to cycle through *both → download → upload*

## Requirements

- Windows 10 or newer (the data source is PowerShell / Windows network adapter statistics)
- [Node.js](https://nodejs.org/) (version 20 or newer) available in your `PATH` – the plugin has to read system values, so unlike the Weather plugin it is not a pure HTML plugin

## Install

1. Download the latest zip from the [Releases](../../releases) page (or clone this repo).
2. Copy the folder `com.example.netspeed.sdPlugin` into your OpenDeck plugins folder
   (Windows: `%appdata%\opendeck\plugins`).
3. Restart OpenDeck – the action **Net Speed → Netzwerk-Geschwindigkeit** appears in the list. Drag it onto a key.

The folder already contains its only dependency (`ws`), so there is no `npm install` needed.

## Usage

Select the key, then in the settings panel:

| Setting | Description |
|---|---|
| Anzeige | Download + Upload, only Download, or only Upload |
| Adapter | *Automatisch* sums all physical adapters, or pick a single one |
| Einheit | Bytes (`KB/s`, `MB/s`, `GB/s`) or bits (`Kbit/s`, `Mbit/s`, `Gbit/s`) |
| Umrechnung | Step of 1000 (1 MB = 1000 KB) or 1024 |
| Farbe Download / Upload / Hintergrund | Colors of the key |
| Pfeile zeigen | Arrows on/off (without arrows a single value is labelled *Download* / *Upload*) |
| Tastendruck | Key press cycles through both / download / upload |

Want download and upload on separate keys? Just add the action twice and set a different mode on each.

Examples of the automatic unit switching: `999 B/s` → `1.00 KB/s` → `15.3 KB/s` → `2.50 MB/s` → `1.20 GB/s`.

## How the code works

```
com.example.netspeed.sdPlugin/
├── manifest.json     plugin + action definition (UUID, inspector path, Node.js code path)
├── package.json      only dependency: ws (WebSocket client)
├── bin/plugin.js     the plugin itself (Node.js, runs in the background)
├── bin/render.js     number formatting + SVG drawing of the key
├── pi/index.html     settings panel (plain HTML/JS)
├── imgs/             placeholder icons
└── node_modules/ws   bundled dependency
```

**`bin/plugin.js`** connects to OpenDeck via WebSocket and keeps one settings object per key (keyed by `context`). A single long-running PowerShell process reads `Get-NetAdapterStatistics` about every 0.7 s and prints the raw byte counters as JSON. The plugin subtracts the previous sample to get bytes per second and redraws all keys.

| Event | What happens |
|---|---|
| `willAppear` | store settings, clear title, draw |
| `didReceiveSettings` | store settings, redraw |
| `propertyInspectorDidAppear` | send the list of adapters to the settings panel |
| `keyDown` | cycle the display mode (if enabled) |
| `willDisappear` | forget the key |

Key functions in **`bin/render.js`**:

- `fmt()` – divides the value by 1000 (or 1024) until it is below the step, picks the unit and the number of decimals (`2.50`, `48.2`, `152`).
- `buildSvg()` – draws a 144×144 SVG with one or two rows, which is sent to the key with `setImage`.

**Automatic adapter mode** sums up all adapters that are *up* and marked as hardware interfaces, so virtual adapters (VPN, Hyper-V, WSL, …) are not counted twice. If none is found, all active adapters are summed.

Saved settings: `mode, adapter, unit, base, dlColor, ulColor, bgColor, arrows, cycle`.

## Known limitations

- Windows only.
- The plugin was written without access to a real OpenDeck/Windows setup, so please open an issue if something does not work, ideally with the OpenDeck log.
- The key image is sent as SVG. If your key stays empty, the image format may need to be switched to PNG.

## Credits

- Same look & feel as [opendeck_easyweather](https://github.com/stramerb/opendeck_easyweather)

## License

MIT – see [LICENSE](LICENSE).
