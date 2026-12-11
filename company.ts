export type Company = {
  name: string
  slug: string
  sector: string
  seed: number
  repo: string
  timeout: number
  discount: number
  products: [string, string, number][]
  color: string
  tagline: string
}

type Shop = {
  sector: string
  first: string[]
  last: string[]
  taglines: string[]
  goods: [string, string, number][]
}
const shops: Shop[] = [
  {
    sector: "pet fashion",
    first: ["Posh", "Velvet", "Dapper", "Runway"],
    last: ["Paws", "Hound", "Tabby", "Whiskers"],
    taglines: ["Your dog has a gala at eight.", "Black tie. Four legs.", "Dress for the treat you want."],
    goods: [
      ["Boardroom Beagle", "Blazer", 50],
      ["Catwalk", "Boots", 26],
      ["Rainy Retriever", "Raincoat", 33],
      ["Tiny Tiara", "Crown", 18],
      ["Pug Life", "Shades", 15],
      ["Silk Squirrel", "Scarf", 21],
      ["Barkingham", "Cape", 38],
      ["The Meowtfit", "Knitwear", 29],
    ],
  },
  {
    sector: "mechanical keyboards",
    first: ["Click", "Tactile", "Quiet", "Linear"],
    last: ["Clack", "Labs", "Circuit", "Keys"],
    taglines: [
      "Make every typo expensive.",
      "For people who can hear a spacebar.",
      "One more keyboard. Then we stop.",
    ],
    goods: [
      ["The Loud One", "Keyboard", 129],
      ["Bubble Tea", "Switches", 38],
      ["Space Cadet", "Keycaps", 70],
      ["Coil Noir", "Cable", 24],
      ["Moon Rock", "Desk mat", 28],
      ["Escape Hatch", "Macropad", 69],
      ["Silent Treatment", "Foam", 14],
      ["Click Brick", "Case", 90],
    ],
  },
  {
    sector: "sleep gadgets",
    first: ["Drowsy", "Midnight", "Hush", "Pillow"],
    last: ["Orbit", "Cloud", "Factory", "Moon"],
    taglines: ["Outsource your sheep counting.", "Nine more minutes, engineered.", "Dreams sold separately."],
    goods: [
      ["Snooze Button XL", "Alarm", 45],
      ["Cloud Nine", "Pillow", 69],
      ["Lights Out", "Eye mask", 23],
      ["Tidal Nap", "Sound machine", 51],
      ["Glow Slow", "Lamp", 64],
      ["Breeze Please", "Fan", 34],
      ["Snore Score", "Tracker", 99],
      ["The Hibernator", "Blanket", 94],
    ],
  },
  {
    sector: "specialty coffee",
    first: ["Double", "Velvet", "Daily", "Cosmic"],
    last: ["Shot", "Roast", "Grind", "Bean"],
    taglines: [
      "Turn hot water into opinions.",
      "For meetings that could be coffee.",
      "Monday has met its match.",
    ],
    goods: [
      ["Merge Conflict", "Espresso", 19],
      ["Night Shift", "Dark roast", 22],
      ["Half Awake", "Decaf", 18],
      ["Tiny Tornado", "Grinder", 85],
      ["Sip Happens", "Mug", 16],
      ["Pour Decision", "Brewer", 48],
      ["Brew Balance", "Scale", 42],
      ["Cold Snap", "Cold brew", 22],
    ],
  },
  {
    sector: "houseplants",
    first: ["Jolly", "Urban", "Shady", "Little"],
    last: ["Jungle", "Sprout", "Fern", "Grove"],
    taglines: [
      "Tiny roommates. No rent.",
      "You can keep this one alive.",
      "Find your next emotional support fern.",
    ],
    goods: [
      ["Sir Fronds", "Fern", 24],
      ["Spike Lee Jr.", "Cactus", 17],
      ["Big Cheese", "Monstera", 44],
      ["Moody Judy", "Calathea", 32],
      ["Root Suite", "Planter", 29],
      ["Drip Drop", "Watering can", 20],
      ["Sunny Side", "Grow light", 57],
      ["The Climber", "Pothos", 21],
    ],
  },
  {
    sector: "collectible rubber ducks",
    first: ["Lucky", "Floating", "Royal", "Golden"],
    last: ["Quack", "Pond", "Duck", "Splash"],
    taglines: [
      "Your debugger deserves a friend.",
      "Make bath time a board meeting.",
      "For serious collectors of silly things.",
    ],
    goods: [
      ["Captain Waddle", "Sailor", 14],
      ["Quackintosh", "Programmer", 18],
      ["Ducky Stardust", "Rock star", 21],
      ["Sir Quacksalot", "Royal", 22],
      ["Bob Ross Duck", "Painter", 19],
      ["Duck Vader", "Space duck", 16],
      ["Floatzilla", "Giant duck", 52],
      ["Pond Party", "Multipack", 38],
    ],
  },
  {
    sector: "tabletop games",
    first: ["Lucky", "Critical", "Tiny", "Velvet"],
    last: ["Quest", "Goblin", "Roll", "Tavern"],
    taglines: [
      "Roll for free shipping.",
      "The table is set. Bring snacks.",
      "For adventures that end by ten.",
    ],
    goods: [
      ["Wild Magic", "Dice set", 23],
      ["Quest Log", "Journal", 15],
      ["Map of Maybe", "Battle mat", 27],
      ["Goblin Picnic", "Card game", 18],
      ["Fancy Pebbles", "Gem dice", 57],
      ["The Keep", "Dice tower", 42],
      ["Pocket Realms", "Miniatures", 28],
      ["Rules Lawyer", "Rulebook", 32],
    ],
  },
  {
    sector: "novelty stationery",
    first: ["Paper", "Tiny", "Happy", "Inky"],
    last: ["Orbit", "Parcel", "Pencil", "Studio"],
    taglines: [
      "Procrastinate on better paper.",
      "A fresh start on every page.",
      "Lists for people who love lists.",
    ],
    goods: [
      ["Plan B", "Planner", 21],
      ["Mild Panic", "Sticky notes", 9],
      ["Good Point", "Pencil set", 14],
      ["Desk Confetti", "Stickers", 7],
      ["Straight Talk", "Ruler", 11],
      ["The Last Straw", "Pen", 15],
      ["Hold It Together", "Paper clips", 9],
      ["Fresh Page", "Notebook", 17],
    ],
  },
  {
    sector: "cat furniture",
    first: ["Feline", "Cozy", "Purr", "Lofty"],
    last: ["Loft", "Habitat", "Palace", "Manor"],
    taglines: [
      "They will still prefer the box.",
      "Finally, furniture for your landlord.",
      "One-bedroom condos for your cat.",
    ],
    goods: [
      ["The Penthouse", "Cat tree", 159],
      ["Box Deluxe", "Cardboard", 25],
      ["Loaf Lounge", "Couch", 99],
      ["Bird TV", "Window perch", 49],
      ["Nap Trap", "Cat bed", 65],
      ["The Hideout", "Cave", 54],
      ["Tuna Tower", "Scratcher", 44],
      ["Paw Print", "Rug", 32],
    ],
  },
  {
    sector: "novelty socks",
    first: ["Odd", "Woolly", "Happy", "Fancy"],
    last: ["Sole", "Pair", "Feet", "Heel"],
    taglines: [
      "Somewhere, a dryer is plotting.",
      "Two feet. Zero dress code.",
      "Business casual from the ankle up.",
    ],
    goods: [
      ["Pizza Friday", "Crew socks", 14],
      ["Polar Toes", "Thermal", 21],
      ["Cherry Pop", "Ankle socks", 12],
      ["Sock Drawer", "Gift set", 41],
      ["Mellow Yellow", "Tube socks", 13],
      ["Grape Escape", "Knee highs", 18],
      ["Sweet Feet", "Slippers", 25],
      ["The Spare", "Single sock", 7],
    ],
  },
  {
    sector: "hot sauce",
    first: ["Spicy", "Atomic", "Smoky", "Volcanic"],
    last: ["Orchard", "Kitchen", "Pepper", "Pantry"],
    taglines: [
      "Mild is a relative term.",
      "One drop. Several decisions.",
      "Your leftovers just got interesting.",
    ],
    goods: [
      ["Mango Mayhem", "Mango sauce", 14],
      ["Last Warning", "Ghost pepper", 21],
      ["Lime Crime", "Verde", 12],
      ["Honey Trap", "Hot honey", 16],
      ["Smoke Signal", "Chipotle", 13],
      ["The Gauntlet", "Gift pack", 46],
      ["Garlic Breath", "Garlic sauce", 15],
      ["Wing It", "Buffalo", 17],
    ],
  },
  {
    sector: "retro gaming",
    first: ["Pocket", "Neon", "Turbo", "Arcade"],
    last: ["Pixel", "Cabinet", "Replay", "Byte"],
    taglines: ["Save points for grown-ups.", "Insert nostalgia to continue.", "Player two is on the way."],
    goods: [
      ["Button Masher", "Controller", 35],
      ["High Score", "Arcade stick", 99],
      ["Side Quest", "Handheld", 115],
      ["Save State", "Memory card", 19],
      ["Pixel Perfect", "Monitor", 186],
      ["Bonus Stage", "Cartridge", 28],
      ["One More Life", "Console", 144],
      ["Chiptune", "Soundtrack", 22],
    ],
  },
]

const colors = [
  "#5c36b5",
  "#88276b",
  "#126652",
  "#2453ac",
  "#8d3c14",
  "#9f2938",
  "#274876",
  "#065e78",
  "#613c9e",
  "#28602c",
]
const services = ["checkout", "store-api", "payments", "orders", "cart-service", "shop-core", "fulfillment"]

/** The same 32-bit seed creates the same shop on a server or in the game preview. */
export function generateCompany(seed: number): Company {
  let n = seed >>> 0
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0
    let x = n
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)]
  const shop = pick(shops)
  const name = pick(shop.first) + " " + pick(shop.last)
  const slug = name.toLowerCase().replaceAll(" ", "-")
  const pool = [...shop.goods]
  const products: Company["products"] = Array.from({ length: 6 }, () => {
    const [title, category, base] = pool.splice(Math.floor(random() * pool.length), 1)[0]
    const price = Math.round(base * (0.81 + random() * 0.4)) * 100
    return [title, category, price]
  })
  return {
    name,
    slug,
    seed: seed >>> 0,
    sector: shop.sector,
    repo: slug + "-" + pick(services),
    timeout: 500 + Math.floor(random() * 19) * 50,
    discount: 4 + Math.floor(random() * 15),
    color: pick(colors),
    tagline: pick(shop.taglines),
    products,
  }
}
