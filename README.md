# GrandFun

A third-person San Francisco you play in the browser. Make a character, put your own picture
on their shirt, then drive, ride, punch bins and throw a block party. Best with a DualSense
controller; keyboard works too.

|                                                              |                                                                  |
| ------------------------------------------------------------ | ---------------------------------------------------------------- |
| ![The main menu](docs/screenshots/menu.jpg)                  | ![Putting a picture on a shirt](docs/screenshots/creator.jpg)    |
| ![Driving downhill in Free Roam](docs/screenshots/drive.jpg) | ![The party at the end of the story](docs/screenshots/party.jpg) |

- **Career:** arrive with $240, get hired in real companies' (made-up) offices, pay rent, start a company
- **Neighborhood story:** a story in 13 chapters that starts in the Mission
- **Free Roam:** the whole city, no missions. Drive, fly, explore, and work your way up at 180
  companies. New players open it with their first pay in Career

## Run it

Needs Node 22.12+, pnpm 11 and [git-lfs](https://git-lfs.com) (Free Roam's city model uses it).

```sh
git lfs install && git lfs pull
pnpm install
pnpm dev   # http://localhost:5173
```

Built with Three.js. More in [gameplay](docs/GAMEPLAY.md) and
[architecture](docs/ARCHITECTURE.md); read [`CLAUDE.md`](CLAUDE.md) before changing code.
