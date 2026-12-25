/** The made-up companies on the Island Exchange. All names, tickers and stories are invented. */
export type Industry = 'tech' | 'fun' | 'toys' | 'transport' | 'explore' | 'food';
export type Temper = 'calm' | 'medium' | 'jumpy';
/** First a heads-up; the next day either what it pointed to (and why the price moved) or a surprise (and why). */
type Story = readonly [clue: string, result: string, why: string, surprise: string, whyNot: string];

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
  /** Four stories whose heads-up points up, four that point down. */
  good: readonly Story[];
  bad: readonly Story[];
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
      ['Quillpad shows its new pen tomorrow', 'Quillpad’s new pen sells out', 'More pens sold means more money coming in.', 'Quillpad’s new pen leaks ink', 'Shops send it back, so the money goes back too.'],
      ['200 schools may order Quillpad tablets', '200 schools order Quillpad tablets', 'A big order is money the company can count on.', 'The schools pick another tablet', 'Everyone expected the order, and it did not come.'],
      ['Quillpad tests a cheaper screen', 'Quillpad’s cheaper screen works', 'Lower costs leave more profit from each tablet.', 'Quillpad’s cheaper screen cracks in the test', 'It must keep paying for the dear one.'],
      ['Artists vote for the best tablet tomorrow', 'Quillpad wins the artists’ vote', 'Happy buyers tell their friends.', 'Quillpad comes last in the artists’ vote', 'Buyers may look at other tablets.'],
    ],
    bad: [
      ['Quillpad’s new tablet may be late', 'Quillpad’s new tablet is three months late', 'No new tablet means fewer sales for now.', 'Quillpad’s new tablet is ready on time', 'People feared a delay, so this is good news.'],
      ['Battery prices are going up', 'Quillpad pays more for batteries', 'Higher costs leave less profit from each tablet.', 'Quillpad had already bought a year of batteries', 'It planned ahead, so the higher price does not matter.'],
      ['Some Quillpad pens have stopped working', 'Quillpad must replace thousands of pens', 'Replacing pens for free costs a lot.', 'A quick update fixes every Quillpad pen', 'No pens to replace, and buyers are pleased.'],
      ['Shops say tablets are selling slowly', 'Quillpad sold fewer tablets than planned', 'Fewer sales means less money.', 'Quillpad sold more than ever online', 'Shops were slow, but its own website was busy.'],
    ],
  },
  {
    sym: 'WOBL', name: 'Wobblecast', industry: 'tech', temper: 'medium', start: 4500, beta: 1.2, volume: 55_000,
    about: 'Streams cartoons, music and how-to shows to homes.',
    earns: 'Families pay every month to watch. Companies pay to show their adverts.',
    costs: 'Making shows and running big computers.',
    good: [
      ['Wobblecast’s big new cartoon starts tonight', 'Wobblecast’s cartoon is the most watched show', 'A hit show brings new families who pay monthly.', 'Few people watch Wobblecast’s new cartoon', 'It cost a lot to make and brought few new families.'],
      ['Wobblecast gives new homes a free week', 'Wobblecast signs up 300,000 new homes', 'More homes means more money every month.', 'Most free-week homes leave Wobblecast', 'They watched for free and did not stay to pay.'],
      ['Big brands are meeting Wobblecast about adverts', 'Brands book more adverts on Wobblecast', 'Adverts are the second way it earns money.', 'The brands take their adverts elsewhere', 'Money it hoped for will not come.'],
      ['Wobblecast tries a cheaper computer room', 'Wobblecast cuts its computer bill', 'Spending less leaves more profit.', 'Wobblecast’s new computers are too slow', 'It must pay to move everything back.'],
    ],
    bad: [
      ['Wobblecast’s computers are getting very hot', 'Wobblecast goes offline for an evening', 'Unhappy families may stop paying.', 'Wobblecast fixes its computers with no break', 'Nobody missed a show.'],
      ['A favourite show may leave Wobblecast', 'The favourite show leaves Wobblecast', 'Fans of that show may leave too.', 'The favourite show stays three more years', 'Fans stay, and so does their money.'],
      ['Wobblecast will raise its monthly price', 'Some homes quit Wobblecast after the price rise', 'Fewer homes can mean less money.', 'Almost every home stays with Wobblecast', 'The same homes now each pay more.'],
      ['Wobblecast’s new film is costing extra', 'Wobblecast’s film goes far over its budget', 'Higher costs leave less profit.', 'Cinemas pay to show Wobblecast’s film', 'The extra money covers the extra cost.'],
    ],
  },
  {
    sym: 'MGAT', name: 'Merrygate Parks', industry: 'fun', temper: 'medium', start: 3600, beta: 1.0, volume: 31_000,
    dividend: { every: 56, first: 34, part: 0.007 },
    about: 'Runs four theme parks with rides, shows and hotels.',
    earns: 'Sells tickets, food, hotel rooms and souvenirs.',
    costs: 'Workers, electricity and keeping rides safe.',
    good: [
      ['Merrygate opens a water coaster tomorrow', 'Crowds queue for Merrygate’s water coaster', 'A new ride brings more visitors.', 'Merrygate’s water coaster fails its safety check', 'It stays closed until it is fixed.'],
      ['Sunny holiday weather is on the way', 'Sunshine brings record crowds to Merrygate', 'More visitors buy more tickets and food.', 'So hot that people skip Merrygate for the beach', 'The parks stay half empty.'],
      ['Merrygate starts selling yearly passes', 'Merrygate sells one million yearly passes', 'Passes are paid for before anyone visits.', 'Few people buy Merrygate’s yearly pass', 'Most visitors say it costs too much.'],
      ['Merrygate asks to build a fifth park', 'Merrygate may build its fifth park', 'A new park could earn money for many years.', 'The town says no to Merrygate’s new park', 'The money spent on plans is gone.'],
    ],
    bad: [
      ['A big storm is coming near Merrygate', 'Storms close two Merrygate parks', 'Closed gates mean no tickets sold.', 'The storm misses Merrygate', 'The parks stay open and full.'],
      ['Merrygate’s coaster is making odd noises', 'Merrygate’s big coaster stops for repairs', 'Repairs cost money and fewer people visit.', 'It was only a loose sign on the coaster', 'The ride opens again the same day.'],
      ['Power prices are rising near Merrygate', 'Merrygate’s power bill jumps', 'Rides use a lot of power, so profit shrinks.', 'Merrygate’s solar roofs cover the bill', 'It makes most of its own power now.'],
      ['School starts again this week', 'Merrygate has fewer visitors', 'Fewer visitors means less money.', 'Schools book Merrygate for class trips', 'Buses fill the quiet days.'],
    ],
  },
  {
    sym: 'PXMS', name: 'Pixelmoss Games', industry: 'fun', temper: 'jumpy', start: 4200, beta: 1.2, volume: 61_000,
    about: 'Designs puzzle and adventure video games.',
    earns: 'Sells games. One hit game can earn more than ten small ones.',
    costs: 'Artists and programmers, for years before a game is ready.',
    good: [
      ['Pixelmoss’s puzzle game comes out tomorrow', 'Pixelmoss’s puzzle game is a hit', 'One hit can pay for years of work.', 'Pixelmoss’s puzzle game sells poorly', 'Years of work earned less than it cost.'],
      ['Game testers are playing Pixelmoss’s adventure', 'Pixelmoss’s adventure gets 9 out of 10', 'Good reviews help a game sell.', 'Pixelmoss’s adventure gets 4 out of 10', 'Weak reviews mean fewer sales.'],
      ['Pixelmoss is nearly done with its big game', 'Pixelmoss finishes its big game early', 'Selling sooner means earning sooner.', 'Pixelmoss starts its last level again', 'The game will come out much later.'],
      ['Schools are trying a Pixelmoss maths game', 'Schools buy the Pixelmoss maths game', 'A new group of buyers lifts sales.', 'Teachers find the maths game too noisy', 'The schools do not buy it.'],
    ],
    bad: [
      ['Pixelmoss’s team says it needs more time', 'Pixelmoss moves its big game to next year', 'No game to sell means a long wait for money.', 'Pixelmoss will be on time after all', 'The hard part was finished last night.'],
      ['Players found bugs in Pixelmoss’s new game', 'Pixelmoss stops selling its game to fix bugs', 'Nothing is sold until the fix is ready.', 'Players love the funny Pixelmoss bug', 'Videos of it bring in new buyers.'],
      ['Two top designers may leave Pixelmoss', 'The two designers leave Pixelmoss', 'The next game may take longer to make.', 'The designers stay and lead a new game', 'Their next game already has fans waiting.'],
      ['A rival’s game comes out the same day', 'Pixelmoss loses buyers to the rival game', 'Many people buy only one game a month.', 'The rival’s game is delayed', 'Pixelmoss has the whole week to itself.'],
    ],
  },
  {
    sym: 'CLVB', name: 'Cloverblock', industry: 'toys', temper: 'calm', start: 3200, beta: 0.7, volume: 24_000,
    dividend: { every: 28, first: 9, part: 0.005 },
    about: 'Makes building blocks from recycled plastic.',
    earns: 'Sells block sets in shops all year, and most of all before holidays.',
    costs: 'Plastic, factories and boxes.',
    good: [
      ['Cloverblock’s castle set goes on sale tomorrow', 'Cloverblock’s castle is the top toy', 'A best-seller brings in more money.', 'Cloverblock’s castle keeps falling down', 'Shops give buyers their money back.'],
      ['Cloverblock plans 20 new shops', 'Cloverblock opens 20 new shops', 'More shops can sell more sets.', 'Cloverblock’s new shops cost too much to rent', 'It must cancel them and pay a fee.'],
      ['Recycled plastic is getting cheaper', 'Cloverblock pays less for plastic', 'Lower costs leave more profit in each box.', 'The cheap plastic is the wrong kind', 'A month of blocks must be made again.'],
      ['Libraries want build clubs', 'Libraries buy Cloverblock sets', 'A steady new buyer helps sales.', 'Libraries choose wooden blocks', 'Cloverblock misses a big order.'],
    ],
    bad: [
      ['Cloverblock’s ship is stuck in fog', 'Cloverblock’s sets arrive late', 'Shops cannot sell sets they do not have.', 'Cloverblock’s ship lands early', 'The fog cleared and shelves are full.'],
      ['Buyers say one Cloverblock set has a missing piece', 'Cloverblock must fix the set', 'Sending out pieces costs money.', 'The missing piece was hidden in the lid', 'Nothing to fix, and builders laugh about it.'],
      ['Toy shops say they have full shelves', 'Shops order fewer Cloverblock sets', 'Smaller orders mean less money.', 'Shops clear a whole shelf for Cloverblock', 'Its sets sell faster than other toys.'],
      ['A Cloverblock factory machine is worn out', 'Cloverblock’s factory stops for repairs', 'Fewer sets are made until it opens.', 'A new machine doubles Cloverblock’s speed', 'It can fill more orders each day.'],
    ],
  },
  {
    sym: 'TMKT', name: 'Tumblekite', industry: 'toys', temper: 'medium', start: 1800, beta: 0.9, volume: 18_000,
    about: 'Makes kites, balls and garden games.',
    earns: 'Sells outdoor toys. Warm, windy weather sells the most.',
    costs: 'Cloth, string and delivery vans.',
    good: [
      ['Kite festival tomorrow, and wind is forecast', 'Wind and a festival send kite sales up', 'Good kite weather means more kites sold.', 'No wind at the kite festival', 'Kites stay on the ground and few are sold.'],
      ['Beach shops are trying Tumblekite’s glow ball', 'Every beach shop now sells the glow ball', 'More shops means more sales.', 'The glow ball does not glow at the beach', 'Sand gets inside, so shops send it back.'],
      ['Tumblekite tests a stronger string', 'Tumblekite’s new string works', 'Kites last longer and buyers are happy.', 'Tumblekite’s new string snaps', 'It must go back to the dearer one.'],
      ['Tumblekite will sell in three new countries', 'New countries love Tumblekite', 'New places bring new buyers.', 'Rules stop Tumblekite in the new countries', 'It paid to send kites that must come home.'],
    ],
    bad: [
      ['A rainy week is forecast', 'Rain keeps Tumblekite’s toys indoors', 'People buy fewer outdoor toys in the rain.', 'Tumblekite’s puddle boat sells out', 'It had a rainy-day toy ready.'],
      ['Tumblekite made too many kites', 'Tumblekite sells leftover kites cheaply', 'Cheap prices leave less profit.', 'A big school buys all the leftover kites', 'Full price, and the shed is empty.'],
      ['Another company is copying the glow ball', 'The copy takes some of Tumblekite’s buyers', 'Buyers now have a second choice.', 'The copy breaks, and buyers come back', 'Tumblekite’s ball is the one that lasts.'],
      ['Tumblekite’s old vans keep stopping', 'Tumblekite’s deliveries are late', 'Late deliveries mean lost sales.', 'Tumblekite sends parcels by train', 'It is faster and costs less than the vans.'],
    ],
  },
  {
    sym: 'VLTP', name: 'Voltapede', industry: 'transport', temper: 'jumpy', start: 5400, beta: 1.4, volume: 73_000,
    about: 'Builds long electric buses for cities.',
    earns: 'Cities buy buses and pay Voltapede to look after them.',
    costs: 'Batteries, metal and a giant factory.',
    good: [
      ['A big city chooses its new buses tomorrow', 'The city orders 400 Voltapede buses', 'One large order can fill the factory for a year.', 'The city chooses another bus', 'Everyone thought Voltapede would win.'],
      ['Voltapede tests a longer-lasting battery', 'Voltapede’s battery lasts twice as far', 'A better bus is easier to sell.', 'Voltapede’s new battery overheats', 'It must start the design again.'],
      ['Voltapede adds a second building team', 'Voltapede builds 100 buses in one month', 'Faster building means faster earning.', 'The new team builds the doors backwards', 'Forty buses must be taken apart.'],
      ['Cities may get help to pay for clean buses', 'Cities get help to buy clean buses', 'More cities can afford a Voltapede.', 'The clean bus plan is cancelled', 'Cities will keep their old buses longer.'],
    ],
    bad: [
      ['Voltapede is running low on parts', 'Voltapede’s factory stops for two weeks', 'No buses made means no buses sold.', 'A train full of parts reaches Voltapede', 'The factory never has to stop.'],
      ['A city is unsure about its Voltapede order', 'The city cancels its Voltapede order', 'Money the company counted on will not come.', 'The city doubles its Voltapede order', 'It tried one bus and wanted more.'],
      ['A Voltapede bus door got stuck', 'Voltapede must fix 900 bus doors', 'Fixing them for free is expensive.', 'Only one Voltapede door was broken', 'One small repair, and the rest are fine.'],
      ['Battery metal is getting dearer', 'Voltapede’s batteries cost more', 'Batteries are the biggest cost in a bus.', 'Voltapede’s new battery needs no such metal', 'The higher price does not touch it.'],
    ],
  },
  {
    sym: 'PFER', name: 'Pelican Ferries', industry: 'transport', temper: 'calm', start: 2600, beta: 0.6, volume: 16_000,
    dividend: { every: 28, first: 16, part: 0.006 },
    about: 'Carries people, cars and parcels between islands.',
    earns: 'Sells tickets every day, in every season.',
    costs: 'Fuel, crews and looking after ships.',
    good: [
      ['Pelican Ferries tries a night boat', 'Pelican’s night boat is full', 'One more trip a day means more tickets.', 'Nobody takes Pelican’s night boat', 'It burned fuel for empty seats.'],
      ['Fuel prices are falling', 'Pelican Ferries pays less for fuel', 'Ships burn a lot of fuel, so profit grows.', 'Pelican had promised to buy at the old price', 'Other ferries now pay less than Pelican.'],
      ['The island post picks a carrier tomorrow', 'Pelican wins the island post', 'It gets paid to carry parcels all year.', 'The island post chooses a plane', 'Pelican loses the parcels it had.'],
      ['Holiday bookings are strong on Pelican', 'Holiday trips fill Pelican’s boats', 'Full boats earn more for the same fuel.', 'Big waves cancel the holiday boats', 'Pelican gives the ticket money back.'],
    ],
    bad: [
      ['High waves are forecast', 'Waves stop Pelican’s boats for three days', 'No trips means no tickets.', 'The sea stays calm for Pelican', 'Every boat goes, and every seat is sold.'],
      ['Fuel prices are rising', 'Pelican Ferries pays more for fuel', 'Every trip now costs more.', 'Pelican’s new sails save fuel', 'It uses less, so the higher price hardly matters.'],
      ['A new bridge opens near Pelican’s route', 'Some people drive instead of taking Pelican', 'Fewer tickets are sold on that route.', 'The bridge brings more visitors to Pelican', 'They drive over and sail home.'],
      ['Pelican’s oldest ship needs a check', 'Pelican’s oldest ship needs a new engine', 'A new engine is a big bill.', 'Pelican’s oldest ship passes its check', 'No bill, and it can sail five more years.'],
    ],
  },
  {
    sym: 'HSPK', name: 'Highspark Rockets', industry: 'explore', temper: 'jumpy', start: 2500, beta: 1.3, volume: 88_000,
    about: 'Launches small satellites into space.',
    earns: 'Weather and phone companies pay for each launch.',
    costs: 'Rockets, fuel and lots of testing.',
    good: [
      ['Highspark launches a rocket tomorrow', 'Highspark’s rocket reaches space', 'A safe launch wins more customers.', 'Highspark’s launch fails', 'It must pay for the lost satellite.'],
      ['Highspark will try to land its rocket', 'Highspark lands and keeps its rocket', 'Using it again saves the cost of a new one.', 'Highspark’s rocket falls into the sea', 'A new rocket costs a lot.'],
      ['The weather office is choosing a rocket company', 'The weather office books ten Highspark launches', 'Ten launches is years of work.', 'The weather office picks another company', 'Highspark had hoped for ten launches.'],
      ['Highspark tests its new engine', 'Highspark’s new engine passes its test', 'The next rocket is one step closer.', 'Highspark’s engine breaks in the test', 'More testing costs time and money.'],
    ],
    bad: [
      ['Highspark found a small fuel leak', 'Highspark’s launch is stopped by a leak', 'No launch means no payment yet.', 'Highspark fixes the leak and launches', 'The satellite is in space and the customer pays.'],
      ['Highspark cannot hear one satellite', 'Highspark loses the satellite', 'It must pay the customer back.', 'The quiet satellite calls home', 'It was only turned the wrong way.'],
      ['Highspark’s new rocket may be late', 'Highspark’s new rocket is a year late', 'Customers may choose another company.', 'Highspark’s new rocket is ready early', 'Customers can fly sooner than they hoped.'],
      ['A cheaper rocket company has opened', 'A customer leaves Highspark', 'It loses the money from that launch.', 'The cheaper company asks Highspark to help', 'Highspark gets paid to build its engines.'],
    ],
  },
  {
    sym: 'FTHM', name: 'Bluefathom', industry: 'explore', temper: 'jumpy', start: 1500, beta: 1.1, volume: 47_000,
    about: 'Builds robot submarines that map the sea floor.',
    earns: 'Scientists and cable companies pay for maps.',
    costs: 'Robots, ships and repairs.',
    good: [
      ['Bluefathom’s robot looks for a lost ship', 'Bluefathom’s robot finds the lost ship', 'Famous finds bring new customers.', 'Bluefathom searched the wrong bay', 'The long trip cost money and found nothing.'],
      ['A cable company is talking to Bluefathom', 'The cable company hires Bluefathom', 'Two years of steady work.', 'The cable company builds its own robots', 'It is now a rival, not a customer.'],
      ['Bluefathom will try its deepest dive', 'Bluefathom’s robot dives deeper than ever', 'It can now do jobs nobody else can.', 'Bluefathom’s robot is stuck in the deep', 'Getting it back is slow and costs a lot.'],
      ['Ocean scientists compare sea maps', 'Scientists choose Bluefathom’s maps', 'A trusted name wins more jobs.', 'Scientists find mistakes in Bluefathom’s map', 'It must map the bay again for free.'],
    ],
    bad: [
      ['Rough seas are forecast for Bluefathom’s ship', 'Rough seas delay Bluefathom’s job', 'It gets paid only when the map is done.', 'Bluefathom finishes just before the storm', 'The map is done and the money is paid.'],
      ['Salt is getting into Bluefathom’s motors', 'Bluefathom must repair its robots', 'Repairs cost money and time.', 'Bluefathom’s new paint stops the salt', 'Other ship owners want to buy the paint.'],
      ['Bluefathom’s robot has gone quiet', 'Bluefathom loses its robot', 'A new robot is very expensive.', 'The quiet robot swims home by itself', 'It even brings back a finished map.'],
      ['A customer may stop working with Bluefathom', 'The customer leaves Bluefathom', 'That money will stop coming in.', 'The customer asks Bluefathom for more maps', 'It liked the last one best.'],
    ],
  },
  {
    sym: 'CRMB', name: 'Crumbledown Bakery', industry: 'food', temper: 'calm', start: 2200, beta: 0.5, volume: 20_000,
    dividend: { every: 28, first: 2, part: 0.006 },
    about: 'Bakes bread and muffins for shops and schools.',
    earns: 'People buy bread every week, in good times and bad.',
    costs: 'Flour, ovens and early-morning bakers.',
    good: [
      ['Crumbledown bakes a new seed loaf', 'Crumbledown’s seed loaf is a favourite', 'More loaves sold means more money.', 'Crumbledown’s seed loaf is too hard to chew', 'Shops send most of it back.'],
      ['Farmers expect a big wheat harvest', 'Flour gets cheaper for Crumbledown', 'Flour is Crumbledown’s biggest cost.', 'Rain spoils the wheat at the last minute', 'Flour costs more, not less.'],
      ['150 schools want fresh bread', 'Crumbledown will bake for 150 schools', 'Schools buy bread every single week.', 'The schools choose a nearer bakery', 'Crumbledown had already hired more bakers.'],
      ['Crumbledown switches on new ovens', 'Crumbledown’s new ovens use less power', 'Lower bills leave more profit.', 'Crumbledown’s new ovens burn the bread', 'A whole day of loaves is thrown away.'],
    ],
    bad: [
      ['Dry weather is worrying wheat farmers', 'Flour gets dearer for Crumbledown', 'Every loaf now costs more to bake.', 'Rain arrives and saves the wheat', 'Flour stays cheap for Crumbledown.'],
      ['Crumbledown’s main oven is acting up', 'Crumbledown’s main oven breaks', 'Fewer loaves until it is fixed.', 'Crumbledown’s oven only needed cleaning', 'It now bakes faster than before.'],
      ['A supermarket plans to bake its own bread', 'The supermarket buys less from Crumbledown', 'A big buyer now needs fewer loaves.', 'The supermarket’s bread is no good', 'It orders even more from Crumbledown.'],
      ['A Crumbledown muffin box has a wrong label', 'Crumbledown must throw the muffins away', 'Food thrown away earns nothing.', 'Only ten Crumbledown boxes were wrong', 'Ten boxes is a very small bill.'],
    ],
  },
  {
    sym: 'MNGO', name: 'Mangolane Farms', industry: 'food', temper: 'medium', start: 1200, beta: 0.6, volume: 27_000,
    dividend: { every: 28, first: 23, part: 0.005 },
    about: 'Grows mangoes and bottles the juice.',
    earns: 'Sells fresh fruit in summer and juice all year.',
    costs: 'Water, pickers and cold trucks.',
    good: [
      ['Mangolane starts picking tomorrow', 'Mangolane picks its biggest crop ever', 'More fruit to sell from the same trees.', 'Mangolane’s mangoes are still too hard', 'Picking must wait, and so must the money.'],
      ['Judges taste Mangolane’s juice tomorrow', 'Mangolane’s juice wins the taste prize', 'Prizes help shops choose it.', 'Judges say Mangolane’s juice is too sweet', 'Some shops change their minds.'],
      ['Rain is coming to Mangolane’s farm', 'Rain fills Mangolane’s dams', 'It does not need to buy water this year.', 'Mangolane’s rain turns into a flood', 'Some young trees are washed away.'],
      ['A supermarket is trying Mangolane’s juice', 'The supermarket sells Mangolane’s juice', 'Hundreds more shops will stock it.', 'The supermarket makes its own juice', 'Mangolane gets a rival, not a buyer.'],
    ],
    bad: [
      ['Hail is forecast near Mangolane', 'Hail damages Mangolane’s trees', 'Damaged fruit cannot be sold.', 'Nets save Mangolane’s trees from the hail', 'Other farms lost fruit, so its mangoes sell for more.'],
      ['Fruit bats are flying near Mangolane', 'Bats eat part of Mangolane’s crop', 'Less fruit left to sell.', 'The bats eat insects, not mangoes', 'The trees are healthier than before.'],
      ['Every farm has lots of mangoes this week', 'Mangoes sell for less', 'Shops can choose, so they pay less.', 'Mangolane turns its extra mangoes into juice', 'Juice keeps for months and sells for more.'],
      ['Mangolane’s cold trucks are old', 'Mangolane’s truck breaks and fruit spoils', 'Spoiled fruit cannot be sold.', 'Mangolane borrows new trucks in time', 'All the fruit reaches the shops.'],
    ],
  },
];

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
  swings: ['Swings', 'How much this price usually jumps around. Bigger swings can mean bigger gains or bigger losses.'],
  dividend: ['Dividend', 'A little of the company’s profit, paid to everyone who owns its shares. The share price drops by the same amount.'],
  line: ['Line chart', 'The line joins the prices, from old on the left to new on the right.'],
  candle: ['Candle chart', 'Each candle is one slice of time: the thick part goes from first to last price, the thin line shows the highest and lowest.'],
  market: ['Market order', 'Buy or sell right now at today’s price.'],
  limit: ['Limit order', 'You choose the price. The order waits until the market reaches it, or until you cancel.'],
  held: ['Held for orders', 'Coins put aside for buy orders that are still waiting. Cancel the order and they come back.'],
  saved: ['In family savings', 'Coins you put in a saving plan. They come back when the days are over, or earlier if you ask.'],
  avg: ['Average cost', 'What you paid for each share, on average.'],
  value: ['Market value', 'What your shares would sell for right now.'],
  unreal: ['Unrealised profit', 'What you would gain or lose if you sold now. It changes until you sell.'],
  real: ['Realised profit', 'What you really gained or lost on shares you already sold.'],
  spread: ['Spread out', 'Owning different kinds of companies, so one company’s news does not move everything.'],
  cost: ['Money put in', 'What you paid for the shares you still own.'],
  industry: ['Industry', 'A group of companies that do the same kind of work.'],
  clue: ['Heads-up', 'News about something that is about to happen. It is right about 4 times out of 5.'],
  surprise: ['Surprise', 'Something nobody expected. Prices move more when people are surprised.'],
  watch: ['Watchlist', 'Companies you want to keep an eye on. Tap the star to add one.'],
} as const satisfies Record<string, readonly [string, string]>;
export type TermId = keyof typeof TERMS;
