# Status

Where the game stands, what the last round changed, and what is still rough. `README.md` describes
the game, `AGENTS.md` the working rules, `docs/BUILDINGS.md` the building system.

Live: https://georgiatech-simulator.vercel.app

## What the last round changed

**Easier carjacking**

- `E` takes a car from 6 m off its side instead of about 3, and a GTPD cruiser from 11 m, even
  while it is still rolling at up to 9 m/s (about 20 mph), so one closing in on a wanted player
  on foot can be stolen before it runs them down (`src/player/rides.js`, `nearestTakeable` in
  `src/traffic/vehicles.js`). Play-tested: a cruiser at 9 m doing 9 m/s offers "Take the GTPD
  cruiser (carjack)" and `E` puts you in it; at 14 m nothing is offered.

**Walking into two buildings**

- The Peterson Hall lobby and the West Village dining hall can be walked into on foot
  (`src/world/interiors`, specs in `src/data/interiors/west.js`, how it works in
  `docs/INTERIORS.md`). The doors on the building's own entrance features stand open; the place label
  names the room. Peterson's lobby is the double-height glass link between the towers: terrazzo,
  front desk, a mailroom wall, a lounge, tube lights hanging from a slatted wood ceiling, and in its
  north-west corner a 1.74 m residence corridor with oak doors in alcoves, running 24 m west down
  the N-West bar to a stair door. West Village is a 31 x 36 m hall behind the glass of its 8th St
  and terrace sides, entered through the east door pair off the terrace: the walk from the door
  runs between four columns to a pizza oven, with three more servery stations under coloured hoods
  and menu boards along the back wall, rows of four-seat tables, two long tables, round tables,
  booths on the east glass, a window bar on the north glass, a timber-slat ceiling and drum lights.
- From outside you see into both through the glass, by day and lit warm at night, from about 110 m
  (60 m on a phone); further away the buildings are as they were.
- Rides stay outside: a ride cannot get through a door and switching to one indoors is refused
  ("No rides indoors · step outside first", one toast however many keys are pressed), and the
  tutorial's ride tip waits until you are outside. Officers on foot follow you in; nothing else does.
- Indoors the camera comes in closer and stays under the ceiling and inside the walls.
- Numbers: the corridor (width, ceiling, door heads, alcoves, colours), Peterson's double height
  and glass framing, and West Village's 5.0 m storey, 1.0 m mullion module, frame colour and door
  size come from a LiDAR and photo survey of the outsides and one corridor; the rest of both rooms
  (lobby fit-out, the dining layout) is assumed, and the specs say which is which.

## What the round before changed

**Stealing a helicopter**

- A GTPD helicopter can be taken in the air and flown (`src/player/modes/heli.js`, and "Gets
  stolen" in `src/traffic/helicopters.js`). Hook a web on its skids and reel in with `Shift`: the
  web stops 4 m under it, and the pilot throwing the helicopter about to shake you off is what
  swings you up beside it. `E` grabs a skid while you are within 4.8 m of the skids, no more than
  2 m below them and passing them at 12 m/s or less, which is the top of a swing: on a web reeled
  right in that is open for about half a second every two or three seconds ("E Grab the skid").
  An `E` up to 0.3 s early still catches. One that catches nothing is a fumble ("Missed the
  skid") and a second before the next try. A web-zip past the skids gives one brief chance.
- On the skid you climb for 2.6 s ("Climbing in ▰▰▱▱▱▱ hold on") while the pilot keeps throwing
  it about. Until you are in, a bean-bag from another helicopter or from the ground knocks you
  off as it would on foot, and smoke bombs and missiles have to wait. Then: "The helicopter is
  yours. The pilot took the parachute." and the Grand Theft Rotor achievement.
- It flies like a heavy drone: `W A S D` goes where the camera faces, `Space` climbs, `C`
  descends, `Shift` boosts (36 m/s, 54 boosted, 12 m/s up, 420 m ceiling). It is slow to get
  going, coasts when you let go, banks into turns and stops against buildings, roofs, bridge
  decks and the ground. It lands on streets and on roofs.
- GTPD does not let it go. Taking one is a star more, four at least, and $25,000 on the report
  ("Grand theft helicopter (the pilot wants his thermos back)"). The next helicopter takes off
  20 s later and the others come down to your height. Helicopters, cruiser crews and officers on
  foot fire bean-bags at the cabin through the same aim line and lock as before, and it is a
  bigger target than a person. Each hit, each wall taken faster than 14 m/s and each landing
  harder than 11 m/s costs one of six points of hull (the gauge reads "HULL 5/6"). At two it
  smokes and an alarm beeps; at none it goes down and throws you out. Your own missiles do not
  lock onto the one you stole.
- `E` 8 m up or more bails out: you are back in Swing in mid-air and the helicopter comes down
  on its own. `E` once landed gets out: it stands there with the rotor winding down, and `E`
  beside it ("Fly the helicopter") flies it again. GTPD tows it 150 s after you got out, once
  you are 90 m away and not looking.
- Arrested in it, you are released on foot at headquarters and the report adds the impound.
  With the stars gone it is still yours.
- Phones: the stick flies it, the jump button climbs, Down descends, Use grabs, bails out and
  gets out.
- GTPD's own helicopters banked away from their turns. They lean into them now.
- The camera behind a stolen helicopter looks over its roof instead of through its rotor, so
  the crosshair is on what is in front of it.

**Missiles at cruisers**

- From the seat of a stolen helicopter the launcher is always live, and flown within 40 m of
  the street it takes GTPD's cruisers as well (`src/player/missiles.js`, `Units.blast` in
  `src/traffic/units.js`). Hold the crosshair on a cruiser within 170 m, inside about 2° (a
  helicopter gets 3°) with nothing in between, for 0.55 s and it locks; a locked missile steers
  at where the car is going. One fired without a lock goes to the spot on the ground the
  crosshair is on. Higher than 40 m the sight reads "Too high for cruisers", nothing locks, and
  a missile fired anyway does nothing to a car. On foot and from every other ride missiles are
  still for helicopters only.
- A cruiser that is hit is thrown off the road burnt black with its lights out, burns for 7 s
  and smokes for 16. Its crew gets out and comes after you on foot. The wreck stays in the way
  for at least 18 s and is cleared away once nobody is looking (50 s at most). It cannot be
  taken with `E`, and running into it is not a charge.
- It is a crime of its own: four stars at least and $12,000 a cruiser on the report ("Blowing
  up a GTPD cruiser (the crew got out, the radar gun did not)"), and the Air to Ground
  achievement. Each one holds the next reinforcement back 12 s, 36 s at most.
- Any cruiser counts, in the pursuit, on patrol or back in traffic, except one on a blue-light
  call.

## Earlier

**Missiles**

- `Z` fires a missile, and it is only good against GTPD's helicopters (`src/player/missiles.js`).
  It works while one is up, from any ride except the drone and a bus seat. Hold the crosshair on
  a helicopter within 260 m (inside about 3°, or its own width when it is close, with nothing in
  between) for 0.55 s and the sight locks: red brackets, a beep, "Locked · 47 m · Z". A locked
  missile steers at where its helicopter is going at 85 m/s; one fired without a lock flies dead
  straight along the crosshair. It goes off against a wall, a roof or the ground and burns out
  after 4 s, and none of that hurts anybody. You carry three; each comes back 14 s later.
- A helicopter that is hit spins down trailing black smoke and blows up where it lands (stand
  under it and you are knocked over). A web on its skids lets go, an officer on its rope goes with
  it, one already on the roof carries on alone.
- It is a crime of its own: four stars at least and $20,000 on the arrest report. Nothing takes
  off for 30 s afterwards, and the clock that brings more helicopters goes back to what the ones
  still flying had earned, so with one of three shot down the third is a full minute away again.
- The sight shows whenever a helicopter is up (a white ring, "Z · Missile"), a chip beside the
  smoke chip counts the missiles, the controls panel shows `X / Z` on the smoke line while there is
  something to shoot at, and phones get a red Missile button.

**Losing a helicopter**

- Under the crown of a tree nobody is seen from the air: no sight, no bean-bags. The helicopter
  goes to searching and you are told once ("Under the trees a helicopter can't see you").
  Officers and cruisers on the ground see under trees as before.
- A smoke bomb that bursts beside you blinds every helicopter for 5 s, on top of hiding you in
  the cloud. After that they are searching, and a searching helicopter only finds what its
  searchlight is on.

**Smoke bombs**

- The cloud is 10 m across at full size instead of 7, stands taller (it hides you from above as
  well as from the side), fills in 1 s and lasts 22 s before it thins instead of 14. A bomb comes
  back every 14 s instead of 20.
- Officers caught in it stay dazed for 4 s after they get out instead of 2.5, and a dazed
  officer no longer notices you just for being close.

**The door gun**

- A helicopter fires about every 4.2 s instead of every 5.9, reaches 80 m instead of 62 and its
  round flies at 62 m/s instead of 52. The aim line, the lock and the dodge are the same.

**GTPD helicopters**

- GTPD has an air unit (`src/traffic/helicopters.js`). None at no, one or two stars. At three stars
  one is sent only for a player who has stood on a roof out of the ground officers' reach (6 m or
  more above the street) for 4 s while GTPD knows where they are; once it is up it stays for the
  rest of the pursuit, on the ground too. At four and five stars one comes at once whatever you are
  doing, and more keep coming the longer you hold out: the second after 40 s at four stars or
  more, the third 60 s after that, then 90 s, 120 s and so on (number 2, 3, 4, 5, 6 at 40, 100,
  190, 310 and 460 s); at five stars that clock runs half as fast again. There is no cap in the
  rules; eight in the air at once is the drawing budget, about 14 minutes at four stars away.
- Every helicopter takes off from GTPD headquarters on Hemphill Avenue, climbs out of the yard
  and flies to you at up to 95 m/s: 13.5 s to the middle of campus, 29.5 s to the far corner of
  the map. When the pursuit ends they fly home; after an arrest they are gone with the cruisers.
- It orbits you 34 to 50 m out and 26 to 44 m up, a lap every 40 s, over the roofs and never
  through them, several spread round the circle and never closer than 14 m to each other. A
  searchlight follows you, strong at night and faint by day.
- While GTPD knows where you are a helicopter with line of sight within 240 m counts as GTPD
  seeing you, and smoke blocks it. Once you are lost it has no view from above: it flies to where
  the search is and finds you only if you are inside the 20 m pool of its searchlight with nothing
  in between. A tall building, a bridge deck or a smoke cloud still breaks contact.
- A marksman in the door fires bean-bag rounds (a net at your drone) through the same aim line,
  lock and visible round as the officers', about every 6 s a helicopter and never more at once than
  the stars allow. Not at a car, the Wreck, a bus passenger or someone already down.
- A roof is no longer safe. Stay down or stand still for 2 s on a roof at three stars or more
  with a helicopter watching and it comes to a hover 13 m over the roof, drops a rope, and an
  officer slides down and comes for the cuffs. Leave the roof and the officer is winched back up.
  Two ropes at most at once.
- A web sticks to a helicopter's skids. It carries you and the web swings from it as it flies; the
  pilot sags, then climbs, then after 4 s throws the helicopter from side to side to shake you
  off, and its own marksman cannot shoot you while you hang there. The web-zip works on it too,
  and the first swing is the Get to the Chopper achievement.
- You are told: a toast when one takes off ("GTPD has a helicopter up", or "Up on a roof? GTPD has
  a helicopter up." at three stars, then "Another GTPD helicopter is up: 3 now"), "A GTPD
  helicopter is on you" when it first sees you, a rotor sound that grows as it closes, a line in
  the pursuit readout ("Helicopter" or "3 helicopters", with "on you" or "searching"; it takes the
  place of the tip line so the readout stays the same height) and white markers on the minimap and
  the big map.

**GTPD and the Stinger**

- Riding a Stinger as a passenger used to make you untouchable at any number of stars: nothing
  stopped the bus and no officer could get on. Now, while GTPD knows where you are, a cruiser
  within 25 m of the bus with sight of it for 1.5 s has the driver pull over to the kerb and wait
  ("GTPD is pulling the bus over"). An officer who stands at the door of the stopped bus for a
  second boards: at one star the ticket is written aboard and the bus carries on; at two stars and
  up you are taken off and cuffed beside the bus, and the bus goes back to its route.
- Until the officer is at the door you can still get off with `E` ("Get off before GTPD boards"),
  hop off onto a ride or take the wheel with `R`.
- Riding is still a way to lie low: a passenger GTPD has lost track of is only noticed from within
  30 m, so a bus nobody saw you board carries you out of the search.

**Cruisers**

- Ramming a GTPD cruiser with no stars always counts now. A cruiser driving away after a pursuit,
  a ticket or a blue-light call was exempt, and one that had gone back into traffic afterwards
  stayed exempt for good, so the cop cars a player was most likely to meet at no stars could be
  rammed for free. Any cruiser you hit gives two stars and that cruiser joins the chase itself.
- The `E` prompt is hidden while you are being cuffed (it used to offer "Hijack the bus" during an
  arrest beside one).

**Parked cars**

- The invisible walls in parking lots were parked cars. Their collision was where it should be,
  but only the cars within about 420 m of where the game started were ever sent to the graphics
  card (the upload was limited to the moving cars' part of the buffer), so everywhere else a lot
  looked empty and still knocked you off a bike or dented a car. All of them are drawn now. The
  same fault made a car you left far from the start invisible but solid.

**Doors and what stands round them**

- Every building that can have a door has one: about 1,450. They come from the entrance nodes
  mapped on OpenStreetMap (`public/data/doors.json`), from footpaths that stop at a wall, and for
  the rest from a rule that puts a front door on the wall facing the nearest walk or street. Before
  this only the 45 or so buildings with an authored entrance had a way in.
- A door suits its building: glass doors under a canopy, a stone surround with a hood, a painted
  door under a porch roof, a steel service door. Each stands on a stoop at the height of the ground
  outside, with steps where the ground falls away, and has a light over it or lanterns beside it.
- About 770 doors get a paved walk out to the path or street they face. After dark the door lights
  throw pools on the ground like the lamp posts do.
- Main entrances of named buildings get planters, a bench and a bin, and on campus a pair of lamp
  posts with navy and gold banners (none of this on phones). Short building names go up in letters
  over a placed main door.
- The bollards, planters and picnic tables that are on the map stand where they really are.

**GTPD**

- Running Buzz over with a car knocks him flying and is five stars at once, with its own line on
  the charge sheet. On a scooter or bike it only counts as knocking someone over.
- From three stars the drone cannot take off (the slot greys out and `Tab` skips it) and fast
  travel on the map is off. Swinging off the companion drone still works.
- The blue-light emergency phones work. Press one with `E`: the lamp strobes, a cruiser drives to
  the nearest kerb, an officer walks over, has a word and leaves. The third call in five minutes is
  a charge and one star. Pressing one while wanted tells dispatch where you are. The fifteen phones
  on the map stand where they really are; the rest are spaced along the walks as before. A cruiser
  held up on the way where you cannot see it (a Stinger at its stop on a one-lane road, a queue) is
  moved on past the hold-up.
- A one-star ticket for a player on foot now completes (the officer used to stop short).
- Officers on foot can be run over with any ride doing more than a crawl: they are knocked flying,
  lie there four seconds and get up to chase again. It is a star more, three at least, and $1,500 a
  time on the charge sheet against $450 for a civilian, so it counts toward the biggest fine.
- GTPD gets into Bobby Dodd. The only ways onto Grant Field are two 1.5 m slots between the stands,
  too narrow for a cruiser (or the Wreck), so a player who switched to a ride on the field could run
  people down forever while the cruisers waited outside. Now a cruiser stopped at the nearest kerb
  sends its officers in on foot whatever you ride; they find the slots over a 1 m grid of open
  ground when the footpaths don't lead there (`src/traffic/overland.js`). Off the roads, officers
  throw spike strips in front of a ride: flat tyres first, then a second strip puts a car on its
  rims, a 1.4 m/s crawl that can't knock anyone down, and they pull you out.
- Smoke bombs (`X`): you carry five and each one comes back 20 s after it's thrown. On foot it lands
  a few metres ahead (you stand in the edge of the cloud), from a ride it drops behind you. No unit
  or officer sees into or through a cloud, officers caught inside stagger about coughing, and one
  that bursts near you starts the search at the smoke. The HUD shows how many you have while GTPD is
  after you or one is coming back.

**President's photo stall**

- Dr. Timothy C. Lieuwen, president of Georgia Tech since November 2026, stands on Tech Tower Lawn
  beside a camera on a tripod and a sign. He waves when you come near. Press `E` and you pose beside
  him with Tech Tower behind; after a 3-2-1 the photo comes up framed with a caption and the date,
  and Save photo (or `Enter`) downloads it as a PNG. Nothing leaves the browser. The likeness is the
  game's low-poly figure in a navy suit and gold tie with his hair and face drawn from what we know
  of him; no photograph is used. Saving one unlocks Presidential. Wanted players are turned away.
  The stall is on the map: a navy camera pin labelled "Photo with the President" on the big map
  (search "president" finds it, and it takes a waypoint like any place), and a gold dot on the
  minimap once you are close. Checked against a production build: the pin and label drawn over
  Tech Tower Lawn, the search hit first, the dot beside the player arrow from 50 m away.

**Pickup games**

- Walk onto any court, pitch, diamond or track where a game is on and press `E` to take a player's
  place. Tennis and table tennis are a tiebreak to 7 by 2, with a racket or paddle in your hand: get
  to the ball and press `Space` to swing, aiming where you look (wide shots are harder to return,
  and likelier to go out). Volleyball is rally scoring to 15 by 2: get under the ball and press
  `Space` as it comes down; a set comes to you to spike, and the spike goes where you look; you
  serve every other time your side has it. Basketball is two-on-two to 11 by ones and twos (beyond
  6.75 m): with the ball, `Space` shoots if you face the rim and passes if you don't; the closer
  and the less guarded, the likelier it drops; on defence `Space` beside the ball is a swipe for a
  steal, and standing in a shooter's face halves their chances. Soccer is to 3 goals or 4 minutes:
  run onto the ball, `Space` kicks where you look, a shot if that's on goal, otherwise a pass.
  Football is to 21 or 5 minutes: you are the running back on every play; run it, or behind the
  line `Space` throws to the receiver nearest where you look; on defence you tackle by reaching the
  carrier. Baseball is one turn at bat: `Space` swings, and the timing (just before the pitch
  reaches the plate) decides whether you miss, foul it off, put it in play or hit it out; it goes
  where you look; run to first and beat the throw; three outs end it. The track is a one-lap race
  from a standing start against the two or three runners nearest you, timed and placed. A
  scoreboard sits at the top; in a game your top speed is the others' (a little more in a race)
  and `Space` doesn't jump. Leave with `E` or by walking off. Winning (or two hits, or a home run)
  unlocks Got Next.
- Tennis and volleyball nets are see-through mesh now, not solid bands.
- An officer walking back to the car while you watch keeps walking instead of vanishing after
  20 s (a minute at most, for one who is stuck).

**Landmarks**

- All 220 landmarks can be found. The place whose card came up first used to stay current for as
  long as you stood near it, which kept six smaller landmarks beside or inside bigger ones
  (DramaTech, the Student Center food court, Kaldi's, Whistle Bistro, Bradley, Gold & Bold) from
  ever being discovered and some thirty more from most directions. A landmark not found yet now
  outranks any place already seen and takes the card after five seconds.

**People playing**

- The courts and fields are in use. Doubles and singles rallies on the tennis courts, a football
  play running on Grant Field and the Rose Bowl Field, soccer on Roe Stamps, a pitcher, batter and
  fielders at Russ Chandler and the softball diamond, two-a-side basketball with hoops, sand
  volleyball, table tennis, and runners in the lanes of the tracks. The nets, hoops and goals the
  map lacks are drawn too.
- They play from about 7 in the morning (the tracks from 6) until about 9 at night, with the
  smaller courts not always taken, and walk off when it gets late. A game exists only while you
  are within about 230 m of it (150 m on phones), so the rest of the map costs nothing.
- Drive or ride into a game and the players you hit go down like anyone else in the crowd, and it
  counts against you the same way.

**Clock**

- Switching the day/night cycle off holds the clock, in daylight: if it is dark when you switch it
  off the clock goes to mid-afternoon. The time-of-day slider and `T` still set the held hour, and
  it survives an arrest and a reload.
- The controls panel says what `F` does ("Switch view: first / third person") in every mode.

**Buildings**

- The building renderer was rebuilt: procedural materials (brick, limestone, concrete, metal panel,
  glass, slate, tile...), parametric facades with real window grids, proper roofs (hip, gable,
  mansard, barrel, dome, sawtooth, pyramid), and a kit of features (porticos, colonnades, towers,
  bay windows, arched portals, louvres, fins, trellises, lattice crowns, dome ribs, lettering).
- About 450 named buildings have an authored spec (510 keys in `src/data/buildings/`, nine zone
  files): every named building on campus, in Tech Square and in the Midtown strip. Many are rebuilt
  from parts instead of the mapped outline (Clough, the Student Center, the Library, Van Leer,
  Boggs, the Ferst Center, the CRC, Klaus, McCamish, Peterson, the Georgia Tech Hotel, George and
  Scheller Towers, Bank of America Plaza).
- Peterson Residence Hall is there: two eight-storey grey towers with weathering-steel ends and a
  glass link, built from the published floor plans and checked against a phone LiDAR survey: a
  3.25 m ground storey under seven 2.94 m storeys, staggered two-lite windows in a three-grey panel
  checker, a brick base, warm corten caps, glass stair slots, the lifted south-east bar over a paved
  porch on raking steel V columns with a cedar soffit, a double-height glass lobby, and a brick walk
  from Curran St, a brick plaza and a steel louvre canopy at the south door (real map paths, added in
  `tools/build_campus.py`). It was missing for players because the map data was cached; map data
  URLs now carry a content hash.
- West Village Dining Commons faces east onto the lawn: a 5 m glass ground storey and a tall glazed
  dining floor to 13.9 m on a 1 m mullion grid, a white second-floor slab with a glass guard over a
  raised terrace with steps, slender white posts carrying a thin oversailing roof plane, and a
  corrugated-metal and tan-brick service side on the lane, from the same survey.
- Named campus buildings carry their name in raised letters over the front door, a name board
  stands beside the nearest walk, and the HUD chip names the building you are next to.
- Unnamed buildings (houses, small commercial blocks, distant towers) get one of twenty archetypes
  picked from their size, kind and district.

**Ground**

- Streets: lane lines, bike lanes and sharrows, stop bars, zebra crossings, speed tables, curbs
  with gutters, driveway aprons, painted parking stalls, pavement that ages by district.
- Paths take their material from the map (`surfaces.json`): concrete with joints, Georgia Tech red
  brick with concrete bands, gravel, dirt, real stairs.
- Lawns: mown stripes, clover and bare spots, mulch beds; each sports surface is its own thing.
- Five kinds of tree (oak, loblolly pine, magnolia, crepe myrtle, street tree) plus shrubs.
- Districts differ on purpose (the Hill, campus, east, west, Tech Square, Midtown, Home Park).

**Play**

- Webs and web-zips go where the camera looks: the crosshair shows what a click will latch onto
  (a wall, a roof edge, a tree, or the drone flying out into open sky). `F` switches first and
  third person in every mode, including mid-swing; glide is on `G`.
- The keys for what you are doing stay on screen (controls panel, bottom right) and follow the
  mode's state. It can be turned off in Settings.
- Ground rides steer: slewed input, speed-scaled yaw, tight lock at low speed.
- Buses: get off anywhere, hold `Shift` to fast-forward a ride, `R` to take the wheel, or hijack
  one from the street. The bus you ride drives faster, gets signal priority, and people walking or
  scooting in its lane move over for it. The TransLoc tracker (`B`) is live.
- Pedestrians no longer dive out of the way of cars; a horn only startles them.
- GTPD: cruisers route and intercept over the street graph, set roadblocks and spike strips, and
  officers chase on foot. Only an officer reaching you is an arrest; a cruiser hitting you is not.
  Tasers, bean-bag rounds and nets have a visible aim line and a lock you dodge by changing
  direction; a jammer brings the drone down. Escaping means breaking line of sight and staying
  hidden. The fine is the charges times a multiplier that grows with time evaded and peak stars;
  the arrest report and the stats page keep the personal best.

**Sharing it safely**

- Static site, no backend, no keys anywhere in the repo, its history or the bundle. The only
  requests are the game's own files and Google Fonts.
- `vercel.json` sends a Content-Security-Policy (`script-src 'self'`, `connect-src 'self'`,
  `object-src 'none'`, `frame-ancestors 'self'`) plus nosniff, HSTS, Referrer-Policy,
  Permissions-Policy and COOP.
- `vercel.json` also turns off what the game does not use (`media-src 'none'`,
  `worker-src 'none'`) and sends `Cross-Origin-Resource-Policy: same-origin`.
- Text from the map data is escaped before it reaches the page; toasts go through an allow-list
  sanitiser that keeps a handful of inline tags and one hex colour; saved progress is normalised
  when read; a spawn point in the link is used only if it is a finite spot on the map.
- The debug hook `window.__gt` exists only in dev builds or with `?debug`.
- Reference imagery used while modelling is not in the repo or the bundle. The authoring notes on
  the specs are stripped from the production build, apart from about twenty in `west.js` that are
  passed through helper functions; those only describe what a building looks like.
- An independent review of the tree, the history and the bundle found no key, token or private
  endpoint and no way for a link or saved state to run script. What it did find (a crafted link
  that stopped the game from starting, map names that reached toasts unescaped) is fixed.

## How it was checked

Interiors (play-tests against the dev server and a production build with `?debug`, the `?lowres`
default of the harness, and the viewer):

- Walking in through Peterson's east door, round the lobby, into the corridor to its end and back,
  and out of the west door: the floor stays at 31.56 (0.000 m off; the courtyard walks outside the
  doors are at 31.50-31.52), the glass walls, the corridor walls and its end wall stop the player at
  the radius, the camera never goes above the ceiling of the room it is over and is outside the room
  only while it looks in through an open door, the label reads Lobby / Corridor / the building
  outside. West Village: up the terrace steps (24.83) and in through the east door, along the door's
  axis to the servery, to the north glass, to the drinks counter on the south wall, back, to the
  east glass and out onto the terrace: the floor stays at 24.86, the counters, tables and glass
  stop the player, no step or hole at the sill.
- Keys 2, 3 and 4 indoors leave the player walking with one "No rides indoors" toast on screen.
  A position saved indoors comes back on the room's floor. Three stars indoors and twelve seconds
  of chase threw nothing; two officers set down 13 m (Peterson) and 20 m (West Village, up the
  terrace steps) outside the door came in and made the arrest in 4 and 8 seconds. No crowd NPC was
  ever inside a room.
- Draw calls: 213 at the Tech Green spawn on main and on this branch; near Peterson 103 with the
  interior shown and 101 without; near West Village 133 and 131. The dining hall is 29,500
  triangles (14,900 with `?lowres`), Peterson's lobby and corridor 5,700.
- Contact sheets of Tech Green, Tech Tower, Klaus, the Library and Folk match main apart from the
  rebuilt West Village behind Folk and the viewer's own changes (it now paints path surfaces as the
  game does and frames a building by its visible footprints); the game at the Tech Green spawn
  matches main to 0.3 % of pixels.

Headless play-tests against a production build served with the production headers:

- Swing aiming: 160 looks at each of five spots; every look gets a target, clicks latch onto what
  the crosshair showed.
- Police: a cruiser at 18 m/s knocks a walker down without an arrest; an officer 29 m away makes
  the arrest in about 5 s and the card follows. Standing still, a taser or bean-bag hits; turning
  when the line locks, it misses. Fines and the personal best survive a reload.
- Buses: the bus being ridden averages 7.6 m/s over a minute against 5.5 for the others; a full
  loop of a route has no stuck episodes; stepping off mid-route, taking the wheel and hijacking
  work; the tracker shows all thirteen buses moving while it is open.
- Handling: tight low-speed turns, a lane change in about 1.4 s and slaloms in the car, on the bike
  and on the scooter without a crash.
- Sharing: hostile markup fed to the toast sanitiser comes out as plain text, with and without the
  Content-Security-Policy; links with `?x=a`, `?x=Infinity` and `?h=NaN` start at Tech Green; the
  bundle holds only `index.html`, one script, one stylesheet and the data files, with no
  source maps; every source file passes a static check for undefined names.
- Buildings: contact sheets of each authored building from the dev viewer, and street-level
  screenshots in the game at Tech Green, the Library, Tech Tower, Klaus, Tech Square, Peterson,
  West Village, the Fox and Bank of America Plaza.
- Draw calls stay between 80 and 350 a frame; triangles between 0.4 and 1.3 million.
- This round: the doors on contact sheets from the dev viewer by style, and in the game by day and
  night; the door system adds 113,000 triangles to the 520,000 of the buildings and no draw calls.
  Buzz hit at 14 m/s in the Wreck gives five stars and the charge; at five stars the drone and
  fast travel refuse, at two they work. The cycle switch was clicked with the mouse at 10:35 PM
  (clock to 3:30 PM, held), then `T`, an arrest and a reload. A blue-light call was followed from
  the button to the cruiser leaving at four phones between 11 and 122 m from a road; the call at
  the Skiles phone with a Stinger standing at the Tech Green stop in the cruiser's way took 94 s
  before the cruiser could be moved past a hold-up it kept backing away from, and takes 39 s now.
  Driving the Wreck into the football players on Grant Field knocks them down and raises the
  wanted level. Each sport
  was seen in play in a screenshot at its own venue; a view with a game in it costs 8 to 12 more
  draw calls and 17,000 to 82,000 more triangles, the update takes under 0.2 ms a frame, and the
  games are gone 400 m away and at 3 in the morning.
- Landmarks and officers (against the dev server): a scripted walker coming in from 90 m on eight
  bearings finds every one of the 220 landmarks, with all the others already found and with none;
  before the change six were never found. A real walk up to DramaTech and to Kaldi's with 218
  found ends at 220/220 and the achievement. The Wreck at 16 m/s knocks an officer flying, two
  stars become three, and the arrest report lists it at $1,500 beside a civilian at $450; a
  scooter and a bike at 11 m/s do the same from no stars; a sprinter on foot runs through without
  knocking anyone over, and an officer reaching a stopped car still makes the arrest.
- Bobby Dodd, smoke, the stall and pickup games (against the dev server and a production build):
  the Wreck lapping Grant Field while knocking people down used to reach $12,150 after 150 s with
  no unit or officer closer than 60 m; now officers come through the slots, strip the tyres, and
  the arrest lands after 64 to 86 s (a screenshot shows them on the field beside the Wreck). Smoke
  thrown with officers 9 to 23 m away turns `known` off within 1.5 s, sends them searching and dazes
  the one inside; one comes back 20 s after a throw. The stall was used end to end with `E`; the
  framed photo was read back from the page and a real download started
  (`gt-sim-president-<date>.png`). A bot joined each game with `E` and won tennis 7–0 and soccer
  3–0, and scored a touchdown, played defence and was tackled in football.
- The other games, against a production build: a bot won basketball 11–0 (shots, steals, swipes
  that missed), led volleyball 6–2 after two minutes (points both ways, serves, spikes), batted
  through three outs (balls, catches, a base hit, home runs), and won a one-lap race (3-2-1-Go,
  76.5 s). A football handoff, a look at a receiver and `Space` threw to that receiver, who caught
  it. Screenshots show the bat at the batter's shoulder, the racket in hand and the see-through
  volleyball net. At phone width (390 × 844, touch controls) the big button reads Play in a game
  and the pursuit readout, which used to run off the screen over the speedometer, sits beside it.
- Helicopters, the Stinger, cruisers and parked cars (scripts against production builds, each
  fix first on its own and then all four together in one run with no page errors). On the roof
  of the Coca-Cola USA Building, 79 m up: no helicopter after 12 s at two stars; at three stars
  one leaves headquarters, is overhead 23 s after the third star, and a player who stands still is
  roped down to and arrested at 30 s. Headquarters to the middle of campus takes it 13.5 s and to
  the far corner of the map 29.5 s. At four stars the first was up within 2 s and the second at
  42 s; at five stars they took off at 1, 28, 68 and 128 s. Eight flew between six towers for
  160 s without one inside a building or closer than 12.9 m to another. A web held on a
  helicopter's skids for 10 s while it carried the player 45 m, and a screenshot shows the player
  hanging from one. A frame has 84 draw calls in the test view with none up, 98 with one and 102
  with eight.
  A passenger on a Red route bus at four stars: the bus is pulled over and the arrest made beside
  it 24 s after the stars were given, with a helicopter overhead that never fired at the
  passenger; at one star the ticket is written aboard and the bus drives on; a passenger nobody
  saw board rides out of the search. A cruiser driving away and one that had gone back into
  traffic were rammed at no stars: no stars either time before the fix; two stars and that
  cruiser in pursuit after, for those two and for one on patrol. Parked cars: 42 of 261 reached
  the graphics card before and all 261 after; one 1,633 m from the start is in a screenshot.

- Missiles, cover and smoke (scripts against a production build, helicopters only unless said,
  no page errors). With no helicopter up `Z` says so and keeps the missile. With one overhead
  at four stars: the sight locks 0.6 s after the crosshair is put on it, the missile hits 0.6 s
  after launch from 47 m, the helicopter is on the ground 2.5 s later, and the next one takes off
  30 s after the hit; the arrest report lists it at $20,000. A missile fired at empty sky hits
  nothing and is gone in 4 s. With three up and one shot down, two are left, the clock reads
  40 s and nothing takes off for 30 s. Hanging from a helicopter and shooting it lets the web go.
  A smoke bomb thrown with a helicopter on the player at three stars: lost 0.7 s later, never
  seen again while running out of the cloud, and clear 11 s after the throw (the search runs
  twice as fast with no cruiser near; 22 s otherwise). Stepping under an oak: unseen within
  0.2 s, lost 9.6 s later, clear after 20.6 s. Standing in the open for 45 s one helicopter
  fired 8 bean-bags. A minute of full pursuit at four stars with smoke and a missile in it ran
  clean. Screenshots show the lock brackets on a helicopter, the missile's trail, the fireball,
  the black smoke of one going down, the cloud from inside, and on a phone held sideways the
  red Missile button with the pursuit readout moved up beside the minimap.

- Stealing a helicopter (scripts against a production build, no page errors). A web hooked on
  a helicopter 62 m away reels in to 4 m in 6 s. On that short web the skids were in reach 23%
  of the time with `Shift` held (8 openings in 18 s, half a second each) and 12% while pumping
  as well. A script that presses `E` a quarter of a second after an opening shows, as a person
  would, caught the skid on its first press, 5.3 s after reeling in. The same reaction replayed
  over the recorded swings from eleven starting points takes 2 s at the median and 4 at worst;
  a slower one (0.4 to 0.5 s) takes 5 s and up to 9, with fumbles. `E` with the skids 6 m
  overhead: "Missed the skid", and `E` right beside them during the next second does nothing.
  Beside them without `E`: the prompt and nothing else. Passing them at 20 m/s: not in reach.
  `E` 3.2 m under them on the way up catches 0.18 s later. In the seat 2.7 s after the grab,
  four stars became five with the $25,000 charge. It flew at 36 m/s, 54 boosted, and climbed at
  12. The next GTPD helicopter took off 20 s after the theft, and hovering still the stolen one
  took 3 hits from 4 bean-bags in the half minute after that. `E` in the air: back in Swing, and
  the helicopter came down alone. `C` down onto a roof took 4.3 s with no damage; `E` there: on
  foot beside it, the rotor winding down, "Fly the helicopter", and `E` flew it again. Into a
  wall: "Into a wall. Hull 5/6". The last point of hull: "Your helicopter is going down!" and a
  tumble. Arrested in it: released on foot at headquarters with no helicopter left and "Impound
  + towing for your helicopter" on the report. With the stars cleared it kept flying. Frames had
  79 to 213 draw calls. Screenshots show the player on the skid mid-climb, the helicopter from
  behind in flight with its hull gauge and a GTPD helicopter over it, the parked one with its
  prompt, the controls panel reading "Under a helicopter" with the skids in reach, and on a
  phone held sideways the "Grab the skid" prompt clear of the buttons and, flying one, Boost,
  Use and Down beside the jump button.
- Missiles at cruisers (scripts against a production build, the stolen helicopter put in a
  hover with a clear line to a cruiser, no page errors). 65 m up with the crosshair on a
  cruiser 95 m away: "Too high for cruisers", no lock, and a missile fired at it left it
  driving. 28 m up: locked 0.7 s after the crosshair was on one 78 m away, hit 0.9 s after
  launch; the cruiser slid to a stop as a wreck with its siren off, two officers were on foot
  beside it, the report gained the $12,000 charge and the next reinforcement was 12.6 s away
  instead of 0.6. A missile fired after a third of a second on a stopped cruiser, before any
  lock, hit it 0.9 s later: "Blowing up 2 GTPD cruisers", $24,000. The first wreck was still
  in view and was cleared away at 50 s. On foot `Z` still answers that missiles are for
  helicopters. From the stolen helicopter a missile locked on the next GTPD helicopter 45 m
  away brought it down 0.5 s after launch; one fired at 205 m at a helicopter still flying in
  missed. Screenshots show the lock brackets on a cruiser on the road ahead with the
  helicopter low in the frame, the "Too high for cruisers" sight, the fireball on a cruiser
  with the "Air to Ground" toast, the fire under a column of black smoke a few seconds on,
  and the charred wreck with its lamps out and its crew on foot beside it.

## Known gaps

- Interiors: only two, and only the ground floor; the lobby fit-out and the whole dining-hall layout
  are assumed (no survey footage from inside either). Peterson's corridor runs where the bar's
  corridor should be by the massing, not by a plan. The corridor's room doors do not open.
- Standing in a doorway, the camera behind the player is outside, looking in through the door.

- Grabbing a skid was timed by a script, at a person's reaction time but not by a person: how
  hard it is with a mouse and a keyboard, or with thumbs on a phone, is a guess from those
  numbers. The climb, the flying and the alarm have not been listened to.
- A stolen helicopter stops against buildings, roofs, bridge decks and the ground, but flies
  through tree crowns, poles and other helicopters, and a parked one can be walked through.
- Missiles do nothing to anything but a helicopter, and a cruiser when fired from a stolen
  helicopter flown low: one that goes off on the ground or a wall is a flash and smoke, and an
  ordinary car or a bus is not touched. A helicopter coming down knocks over only the player,
  and only within 7 m.
- The cruisers were hit from a hover a script put the helicopter in, with the view turned
  straight at the car. Nobody has flown down a street and held the crosshair on a moving
  cruiser by hand. A wreck blocks its lane until it is cleared, and traffic waits behind it.
- Any tree hides you from every helicopter whatever side it looks from; it is a rule, not a
  sight line through the leaves.
- The missile was aimed by a script that turns the view straight at the helicopter. Nobody has
  tried to hold the crosshair on one with a mouse or a thumb, and the launch and explosion sounds
  have not been listened to.
- At four and five stars the ground units that park where they last saw you can keep you in
  sight under a bridge for minutes, so hiding there does not lose them (150 s without an escape
  in one test). It is the cruisers, not the helicopters: with the ground units held back the same
  spot lost the helicopters in 18 s.
- The helicopters, the bus arrest and the cruiser fix were checked by scripts in software
  rendering, not by a person at the keys. The rotor sound has not been listened to. A fresh
  three-star roof call straight after an arrest once took longer than 8 s to send the helicopter
  (about 5 s on the rerun). The hidden `E` prompt during an arrest was not tested on its own.

- Doors do not open and there are no interiors. A rule-made front door faces the nearest walk,
  which is not always the side the real entrance is on; an authored `entrance` or `door` in the
  building's spec overrides it. The steps at a door are drawn, not collided with.
- A blue-light phone far from any road (the middle of Tech Green) means a long walk for the
  officer: up to a minute before anyone reaches you. A cruiser stuck behind a bus where you can
  see it waits for the bus.
- In the pickup games you always play the same spot: the running back in football (never the
  quarterback), the last outfield player in soccer, the batter (never in the field) in baseball.
  Runners on the tracks are hard to pick out from far off. The games were checked by a bot on
  the low-resolution path, not by a person in a desktop session or on a phone.
- Roughly a hundred building specs were authored from the satellite view and general knowledge
  only, because street-level reference was not available for them; their `note:` says so. The
  least certain: Boggs, the Ferst Center, Bunger-Henry and Pettit (walls), several fraternity
  houses, the research park north of 10th Street, and the small shops.
- Things the building kit cannot express yet: sloped or faceted curtain walls (NCR, Elevance),
  cantilevers over open ground (CODA, Scheller Tower), onion domes (the Fox), skybridges, murals,
  staggered window patterns, a gable per wing on complex plans.
- Map data errors worked around in specs rather than fixed in the data: some heights (CODA,
  Modera, Hampton Inn, the Flag Building), merged footprints (the hotel, Zelnak), a missing tower
  (Society Atlanta), the mapped name "Whithead" for the Evans Administration Building.
- Curbs are drawn, not collided with: the player still rides the terrain.
- Tree crowns are low-poly; trees more than about 260 m away are simple blobs.
- The ground shader does more per pixel than before. It was measured only in software rendering;
  it has not been profiled on a phone. `?lowres` and the mobile path use the cheaper variant.
- Not play-tested: bikes and scooters in a chase, the one-star pull-over after the pursuit
  rewrite, the touch layout of the Swing buttons.
- Away from the bus being ridden, traffic still waits behind anyone walking in its lane.
- Fonts come from Google Fonts, the one third-party request the page makes.
- No automated test suite: checks are play-test scripts run by hand (`tools/playtest.cjs`).

## Deploying

`main` is production. Pushing does not deploy: deploy `main` with the Vercel CLI or API, then
check the live site loads, sends the security headers and has no `window.__gt` (see `AGENTS.md`).
