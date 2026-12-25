/** The made-up companies on the Island Exchange. All names, tickers and stories are invented. */
export type Industry = 'tech' | 'fun' | 'toys' | 'transport' | 'explore' | 'food';
export type Temper = 'calm' | 'medium' | 'jumpy';
/** [headline, why it moves the price] */
type News = readonly [string, string];

export interface Company {
  sym: string;
  name: string;
  industry: Industry;
  temper: Temper;
  /** Price in cents of a coin on the exchange's first day. */
  start: number;
  /** How strongly it follows the whole market. */
  beta: number;
  /** Shares sold on a normal day, for the volume bars. */
  volume: number;
  /** Pays this part of its price every `every` days, first on day `first`. */
  dividend?: { every: number; first: number; part: number };
  about: string;
  earns: string;
  costs: string;
  good: readonly News[];
  bad: readonly News[];
}

export const INDUSTRY_NAMES: Record<Industry, string> = {
  tech: 'Technology',
  fun: 'Entertainment',
  toys: 'Toys',
  transport: 'Transport',
  explore: 'Exploration',
  food: 'Food',
};

export const COMPANIES: readonly Company[] = [
  {
    sym: 'QUIL', name: 'Quillpad', industry: 'tech', temper: 'medium', start: 4800, beta: 1.1, volume: 42_000,
    dividend: { every: 56, first: 20, part: 0.006 },
    about: 'Makes thin drawing tablets and pens for schools and artists.',
    earns: 'Sells tablets, then sells new pen tips and drawing apps to the same people.',
    costs: 'Screens, batteries and engineers.',
    good: [
      ['Quillpad’s new pen sells out in two days', 'More pens sold means more money coming in.'],
      ['200 schools order Quillpad tablets', 'A big order is money the company can count on.'],
      ['Quillpad finds a cheaper way to make screens', 'Lower costs leave more profit from each tablet.'],
      ['Artists vote Quillpad the easiest tablet to use', 'Happy buyers tell their friends, so sales can grow.'],
      ['Quillpad’s drawing app passes one million users', 'Each new user may buy tips and brushes later.'],
    ],
    bad: [
      ['Quillpad delays its new tablet by three months', 'No new tablet means fewer sales for now.'],
      ['Battery prices rise, Quillpad pays more', 'Higher costs leave less profit from each tablet.'],
      ['Some Quillpad pens stop working and must be replaced', 'Replacing pens for free costs a lot.'],
      ['A school group picks a different tablet', 'Quillpad loses an order it hoped to win.'],
      ['Quillpad sold fewer tablets than it planned', 'Investors expected more, so they pay less for a share.'],
    ],
  },
  {
    sym: 'WOBL', name: 'Wobblecast', industry: 'tech', temper: 'medium', start: 4500, beta: 1.2, volume: 55_000,
    about: 'Streams cartoons, music and how-to shows to homes.',
    earns: 'Families pay every month to watch. Companies pay to show their adverts.',
    costs: 'Making shows and running big computers.',
    good: [
      ['Wobblecast’s new cartoon is the most watched show this month', 'A hit show brings new families who pay monthly.'],
      ['Wobblecast signs up 300,000 new homes', 'More homes means more money every month.'],
      ['Wobblecast will add music at no extra cost', 'More to enjoy means fewer people leave.'],
      ['Big brands book more adverts on Wobblecast', 'Adverts are the second way it earns money.'],
      ['Wobblecast cuts its computer bill', 'Spending less leaves more profit.'],
    ],
    bad: [
      ['Wobblecast goes offline for a whole evening', 'Unhappy families may stop paying.'],
      ['A favourite show leaves Wobblecast', 'Fans of that show may leave too.'],
      ['Wobblecast raises its monthly price and some homes quit', 'Fewer homes can mean less money.'],
      ['New shows cost more to make than planned', 'Higher costs leave less profit.'],
      ['Fewer adverts booked on Wobblecast this season', 'Less advert money comes in.'],
    ],
  },
  {
    sym: 'MGAT', name: 'Merrygate Parks', industry: 'fun', temper: 'medium', start: 3600, beta: 1.0, volume: 31_000,
    dividend: { every: 56, first: 34, part: 0.007 },
    about: 'Runs four theme parks with rides, shows and hotels.',
    earns: 'Sells tickets, food, hotel rooms and souvenirs.',
    costs: 'Workers, electricity and keeping rides safe.',
    good: [
      ['Merrygate opens a new water coaster', 'A new ride brings more visitors through the gate.'],
      ['Merrygate hotels are full for the holidays', 'Full hotels earn the most money.'],
      ['Sunny month brings record crowds to Merrygate', 'More visitors buy more tickets and food.'],
      ['Merrygate sells one million yearly passes', 'Passes are paid for early, before anyone visits.'],
      ['Merrygate plans a fifth park', 'A new park could earn money for many years.'],
    ],
    bad: [
      ['Storms close two Merrygate parks for a week', 'Closed gates mean no tickets sold.'],
      ['Merrygate’s big coaster stops for repairs', 'Repairs cost money and fewer people visit.'],
      ['Merrygate visitors are down this month', 'Fewer visitors means less money.'],
      ['Merrygate’s power bill jumps', 'Rides use a lot of power, so profit shrinks.'],
      ['New park plan is paused', 'Investors hoped for growth and must wait.'],
    ],
  },
  {
    sym: 'PXMS', name: 'Pixelmoss Games', industry: 'fun', temper: 'jumpy', start: 4200, beta: 1.2, volume: 61_000,
    about: 'Designs puzzle and adventure video games.',
    earns: 'Sells games. One hit game can earn more than ten small ones.',
    costs: 'Artists and programmers, for years before a game is ready.',
    good: [
      ['Pixelmoss’s new puzzle game is a surprise hit', 'One hit can pay for years of work.'],
      ['Players give Pixelmoss’s adventure 9 out of 10', 'Good reviews help a game sell.'],
      ['Pixelmoss finishes its big game early', 'Selling sooner means earning sooner.'],
      ['Pixelmoss games come to schools', 'A new group of buyers can lift sales.'],
      ['Old Pixelmoss game sells well again', 'It is already made, so nearly all of it is profit.'],
    ],
    bad: [
      ['Pixelmoss moves its big game to next year', 'No game to sell means a long wait for money.'],
      ['Bugs found in Pixelmoss’s newest game', 'Players wait for a fix before they buy.'],
      ['Pixelmoss’s space game sells poorly', 'Years of work earned less than it cost.'],
      ['Two top designers leave Pixelmoss', 'The next game may take longer to make.'],
      ['Reviews call the new Pixelmoss game too short', 'Weak reviews mean fewer sales.'],
    ],
  },
  {
    sym: 'CLVB', name: 'Cloverblock', industry: 'toys', temper: 'calm', start: 3200, beta: 0.7, volume: 24_000,
    dividend: { every: 28, first: 9, part: 0.005 },
    about: 'Makes building blocks from recycled plastic.',
    earns: 'Sells block sets in shops all year, and most of all before holidays.',
    costs: 'Plastic, factories and boxes.',
    good: [
      ['Cloverblock’s castle set is the top toy this month', 'A best-seller brings in more money.'],
      ['Cloverblock opens 20 new shops', 'More shops can sell more sets.'],
      ['Recycled plastic gets cheaper for Cloverblock', 'Lower costs leave more profit in each box.'],
      ['Libraries buy Cloverblock sets for build clubs', 'A steady new buyer helps sales.'],
      ['Cloverblock factory now makes sets twice as fast', 'It can fill more orders with the same workers.'],
    ],
    bad: [
      ['A ship full of Cloverblock sets arrives late', 'Shops cannot sell sets they do not have.'],
      ['Cloverblock recalls one set with a missing piece', 'Fixing the mistake costs money.'],
      ['Toy shops order fewer Cloverblock sets', 'Smaller orders mean less money.'],
      ['Plastic prices rise for Cloverblock', 'Each box costs more to make.'],
      ['Cloverblock closes a factory for repairs', 'Fewer sets are made until it opens.'],
    ],
  },
  {
    sym: 'TMKT', name: 'Tumblekite', industry: 'toys', temper: 'medium', start: 1800, beta: 0.9, volume: 18_000,
    about: 'Makes kites, balls and garden games.',
    earns: 'Sells outdoor toys. Warm, windy weather sells the most.',
    costs: 'Cloth, string and delivery vans.',
    good: [
      ['Windy spring sends kite sales up', 'Good kite weather means more kites sold.'],
      ['Tumblekite’s glow ball is in every beach shop', 'More shops means more sales.'],
      ['Kite festival chooses Tumblekite', 'Thousands of people will see and buy its kites.'],
      ['Tumblekite finds stronger, cheaper string', 'Lower costs and happier buyers.'],
      ['Tumblekite starts selling in three new countries', 'New places bring new buyers.'],
    ],
    bad: [
      ['Rainy month keeps kites indoors', 'People buy fewer outdoor toys in the rain.'],
      ['Tumblekite has too many kites left over', 'It must sell them cheaply to clear space.'],
      ['Cloth prices rise for Tumblekite', 'Each kite costs more to make.'],
      ['Another company copies Tumblekite’s glow ball', 'Buyers now have a second choice.'],
      ['Tumblekite’s delivery vans break down', 'Late deliveries mean lost sales.'],
    ],
  },
  {
    sym: 'VLTP', name: 'Voltapede', industry: 'transport', temper: 'jumpy', start: 5400, beta: 1.4, volume: 73_000,
    about: 'Builds long electric buses for cities.',
    earns: 'Cities buy buses and pay Voltapede to look after them.',
    costs: 'Batteries, metal and a giant factory.',
    good: [
      ['A big city orders 400 Voltapede buses', 'One large order can fill the factory for a year.'],
      ['New Voltapede battery lasts twice as far', 'A better bus is easier to sell.'],
      ['Voltapede makes its first yearly profit', 'It now earns more than it spends.'],
      ['Cities get help to pay for clean buses', 'More cities can afford a Voltapede.'],
      ['Voltapede builds 100 buses in one month', 'Faster building means faster earning.'],
    ],
    bad: [
      ['Voltapede’s factory stops for two weeks', 'No buses made means no buses sold.'],
      ['A city cancels its Voltapede order', 'Money the company counted on will not come.'],
      ['Voltapede must fix the doors on 900 buses', 'Fixing them for free is expensive.'],
      ['Battery metal gets much more expensive', 'Batteries are the biggest cost in a bus.'],
      ['Voltapede spends more than it earns again', 'Investors worry about when profit will come.'],
    ],
  },
  {
    sym: 'PFER', name: 'Pelican Ferries', industry: 'transport', temper: 'calm', start: 2600, beta: 0.6, volume: 16_000,
    dividend: { every: 28, first: 16, part: 0.006 },
    about: 'Carries people, cars and parcels between islands.',
    earns: 'Sells tickets every day, in every season.',
    costs: 'Fuel, crews and looking after ships.',
    good: [
      ['Pelican Ferries adds a night boat', 'One more trip a day means more tickets.'],
      ['Fuel gets cheaper for Pelican Ferries', 'Ships burn a lot of fuel, so profit grows.'],
      ['Pelican wins the island post contract', 'It gets paid to carry parcels all year.'],
      ['Holiday trips fill Pelican’s boats', 'Full boats earn more for the same fuel.'],
      ['Pelican’s new ship uses half the fuel', 'Lower costs for many years.'],
    ],
    bad: [
      ['High waves stop Pelican’s boats for three days', 'No trips means no tickets.'],
      ['Fuel gets more expensive for Pelican Ferries', 'Every trip now costs more.'],
      ['A new bridge opens near a Pelican route', 'Some people will drive instead.'],
      ['Pelican’s oldest ship needs a new engine', 'A new engine is a big bill.'],
      ['Fewer cars booked on Pelican this month', 'Car tickets earn the most.'],
    ],
  },
  {
    sym: 'HSPK', name: 'Highspark Rockets', industry: 'explore', temper: 'jumpy', start: 2500, beta: 1.3, volume: 88_000,
    about: 'Launches small satellites into space.',
    earns: 'Weather and phone companies pay for each launch.',
    costs: 'Rockets, fuel and lots of testing.',
    good: [
      ['Highspark rocket reaches space on time', 'A safe launch wins more customers.'],
      ['Highspark lands and reuses a rocket', 'Using it again saves the cost of a new one.'],
      ['Weather office books ten Highspark launches', 'Ten launches is years of work.'],
      ['Highspark’s new engine passes its test', 'The next rocket is one step closer.'],
      ['Highspark carries its 100th satellite', 'A long safe record brings trust.'],
    ],
    bad: [
      ['Highspark launch stopped by a fuel leak', 'No launch means no payment yet.'],
      ['Highspark loses a satellite', 'It must pay the customer back.'],
      ['Highspark’s new rocket is a year late', 'Customers may choose another company.'],
      ['Engine test fails at Highspark', 'More testing costs time and money.'],
      ['A customer moves to a cheaper rocket', 'Highspark loses the money from that launch.'],
    ],
  },
  {
    sym: 'FTHM', name: 'Bluefathom', industry: 'explore', temper: 'jumpy', start: 1500, beta: 1.1, volume: 47_000,
    about: 'Builds robot submarines that map the sea floor.',
    earns: 'Scientists and cable companies pay for maps.',
    costs: 'Robots, ships and repairs.',
    good: [
      ['Bluefathom robot finds a lost ship', 'Famous finds bring new customers.'],
      ['Cable company hires Bluefathom for two years', 'Two years of steady work.'],
      ['Bluefathom’s robot dives deeper than ever', 'It can now do jobs nobody else can.'],
      ['Ocean scientists choose Bluefathom maps', 'A trusted name wins more jobs.'],
      ['Bluefathom builds robots for half the cost', 'Each job now leaves more profit.'],
    ],
    bad: [
      ['Bluefathom loses a robot in a deep trench', 'A new robot is very expensive.'],
      ['Rough seas delay Bluefathom’s mapping job', 'It gets paid only when the map is done.'],
      ['Bluefathom’s customer ends its contract', 'That money will stop coming in.'],
      ['Salt water damages Bluefathom’s motors', 'Repairs cost money and time.'],
      ['Bluefathom needs more money to finish its ship', 'Spending is higher than planned.'],
    ],
  },
  {
    sym: 'CRMB', name: 'Crumbledown Bakery', industry: 'food', temper: 'calm', start: 2200, beta: 0.5, volume: 20_000,
    dividend: { every: 28, first: 2, part: 0.006 },
    about: 'Bakes bread and muffins for shops and schools.',
    earns: 'People buy bread every week, in good times and bad.',
    costs: 'Flour, ovens and early-morning bakers.',
    good: [
      ['Crumbledown’s seed loaf is a favourite', 'More loaves sold means more money.'],
      ['Good harvest makes flour cheaper', 'Flour is Crumbledown’s biggest cost.'],
      ['Crumbledown will bake for 150 schools', 'Schools buy bread every single week.'],
      ['Crumbledown’s new ovens use less power', 'Lower bills leave more profit.'],
      ['Crumbledown bread now in airport shops', 'New shops bring new buyers.'],
    ],
    bad: [
      ['Dry weather makes flour more expensive', 'Every loaf now costs more to bake.'],
      ['Crumbledown’s main oven breaks', 'Fewer loaves until it is fixed.'],
      ['A supermarket starts baking its own bread', 'It will buy less from Crumbledown.'],
      ['Crumbledown’s muffins recalled for a wrong label', 'They must be thrown away.'],
      ['Crumbledown pays more for power', 'Ovens use lots of power.'],
    ],
  },
  {
    sym: 'MNGO', name: 'Mangolane Farms', industry: 'food', temper: 'medium', start: 1200, beta: 0.6, volume: 27_000,
    dividend: { every: 28, first: 23, part: 0.005 },
    about: 'Grows mangoes and bottles the juice.',
    earns: 'Sells fresh fruit in summer and juice all year.',
    costs: 'Water, pickers and cold trucks.',
    good: [
      ['Mangolane picks its biggest crop ever', 'More fruit to sell from the same trees.'],
      ['Mangolane juice wins a taste prize', 'Prizes help shops choose it.'],
      ['Rain fills Mangolane’s dams', 'It does not need to buy water this year.'],
      ['Mangolane sells to a new supermarket', 'Hundreds more shops will stock its juice.'],
      ['Bees double Mangolane’s young trees’ fruit', 'More fruit is coming next season.'],
    ],
    bad: [
      ['Hail damages Mangolane’s trees', 'Damaged fruit cannot be sold.'],
      ['Fruit bats eat part of the Mangolane crop', 'Less fruit left to sell.'],
      ['Mangoes sell for less this week', 'There are lots of mangoes, so shops pay less.'],
      ['Mangolane’s cold trucks need repairs', 'Warm fruit spoils before it is sold.'],
      ['Dry spell means Mangolane must buy water', 'Water is a new cost.'],
    ],
  },
];

/** Old tickers (they used real brands) and the made-up company each one became. */
export const SUCCESSOR: Record<string, string> = {
  AAPL: 'QUIL',
  DIS: 'MGAT',
  NTDOY: 'PXMS',
  LEGO: 'CLVB',
  TSLA: 'VLTP',
  GOOG: 'WOBL',
  MARS: 'HSPK',
  PIRATE: 'FTHM',
};

export const INDEX_SYM = 'ISL12';
export const INDEX_NAME = 'Island 12';

/** One-sentence answers to "what does this word mean?" */
export const TERMS = {
  share: ['Share', 'A share is one tiny piece of a company. Own it and you own a little bit of the company.'],
  ticker: ['Ticker', 'A ticker is a company’s short code name.'],
  price: ['Price', 'What one share costs right now, in coins.'],
  change: ['Change', 'How far the price has moved since yesterday’s last price.'],
  percent: ['Percent change', 'The move for every 100 coins: +2% means 100 coins of shares became 102.'],
  index: ['Index', 'One number that shows how all 12 companies are doing together.'],
  open: ['Open', 'The first price of today.'],
  high: ['High', 'The highest price so far today.'],
  low: ['Low', 'The lowest price so far today.'],
  prev: ['Previous close', 'The last price of yesterday.'],
  volume: ['Volume', 'How many shares were bought and sold today.'],
  swings: ['Swings', 'How much this price usually jumps around. Bigger swings can mean bigger losses.'],
  dividend: ['Dividend', 'A little of the company’s profit, paid to everyone who owns its shares. The share price drops by the same amount.'],
  line: ['Line chart', 'The line joins the prices, from old on the left to new on the right.'],
  candle: ['Candle chart', 'Each candle is one slice of time: the thick part goes from first to last price, the thin line shows the highest and lowest.'],
  market: ['Market order', 'Buy or sell right now at today’s price.'],
  limit: ['Limit order', 'You choose the price. The order waits until the market reaches it, or until you cancel.'],
  held: ['Held for orders', 'Coins put aside for buy orders that are still waiting. Cancel the order and they come back.'],
  avg: ['Average cost', 'What you paid for each share, on average.'],
  value: ['Market value', 'What your shares would sell for right now.'],
  unreal: ['Unrealised profit', 'What you would gain or lose if you sold now. It changes until you sell.'],
  real: ['Realised profit', 'What you really gained or lost on shares you already sold.'],
  spread: ['Spread out', 'Owning different kinds of companies, so one bad day does not hurt everything.'],
  cost: ['Money put in', 'What you paid for the shares you still own.'],
  industry: ['Industry', 'A group of companies that do the same kind of work.'],
  watch: ['Watchlist', 'Companies you want to keep an eye on. Tap the star to add one.'],
} as const satisfies Record<string, readonly [string, string]>;
export type TermId = keyof typeof TERMS;
