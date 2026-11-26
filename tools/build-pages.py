# Builds the static guide pages (guide.html, tricks.html, ...) from the content below.
# Run: python3 tools/build-pages.py   (writes the .html files into the repository root)
# The pages share site.css, a header with the Play button and a footer with every page linked, so Google and
# visitors can reach real content from the game. Auto ads are allowed here; the game screen itself shows none.
import os, html

ROOT = os.path.join(os.path.dirname(__file__), '..')
SITE = 'https://www.peakflip.io'
ADS = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-5606045487621821" crossorigin="anonymous"></script>'

NAV = [('guide', 'How to play'), ('tricks', 'Tricks'), ('modes', 'Modes'), ('tips', 'Tips'), ('winter-pass', 'Winter Pass'), ('faq', 'FAQ')]
FOOT = NAV + [('updates', 'Updates'), ('about', 'About'), ('privacy', 'Privacy')]


def page(slug, title, desc, body, updated='2026-11-26'):
    nav = ''.join(f'<a href="/{s}"{" aria-current=page" if s == slug else ""}>{n}</a>' for s, n in NAV)
    foot = ''.join(f'<a href="/{s}">{n}</a>' for s, n in FOOT)
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{SITE}/{slug}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{SITE}/img/peak-flip-run.jpg">
<meta name="google-adsense-account" content="ca-pub-5606045487621821">
{ADS}
<link rel="stylesheet" href="/site.css">
</head>
<body>
<header class="top"><div class="wrap">
  <a class="logo" href="/">Peak Flip</a>
  <nav>{nav}</nav>
  <a class="play" href="/">Play free</a>
</div></header>
<main class="wrap">
{body}
<p class="stamp">Last updated {updated}</p>
</main>
<footer class="foot"><div class="wrap">
  <nav>{foot}</nav>
  <p>Peak Flip is a free low-poly ski trick game that runs in your browser. Made in Norway.</p>
</div></footer>
</body>
</html>
'''


PAGES = {}

PAGES['guide'] = ('How to Play Peak Flip: Controls, Scoring and Combos',
'A complete beginner guide to Peak Flip: keyboard and touch controls, how points work, how combos multiply your score and what ends a run.', '''
<h1>How to play Peak Flip</h1>
<p class="lead">Peak Flip is an endless downhill ski game. You ride down a mountain that never ends, launch off kickers, flip, spin and grab in the air, slide rails and collect coins. The further you ride and the bigger your tricks, the higher your score.</p>
<img class="shot" src="/img/peak-flip-run.jpg" alt="A skier doing a flip above a trail of coins in Peak Flip" width="1400" height="788">

<h2>Controls on a computer</h2>
<table>
<tr><th>Key</th><th>What it does</th></tr>
<tr><td><kbd>A</kbd> <kbd>D</kbd> or <kbd>&larr;</kbd> <kbd>&rarr;</kbd></td><td>Steer left and right on the snow. In the air they spin you.</td></tr>
<tr><td><kbd>Space</kbd></td><td>Jump. You can jump anywhere, but kickers send you much higher.</td></tr>
<tr><td><kbd>W</kbd> <kbd>S</kbd> or <kbd>&uarr;</kbd> <kbd>&darr;</kbd></td><td>Flip forward or backward while you are in the air.</td></tr>
<tr><td>Spin and flip together</td><td>A sideflip. Holding a flip key and a spin key at the same time rolls you sideways.</td></tr>
<tr><td><kbd>G</kbd></td><td>Hold to grab your skis. Tap again in the air to switch to another grab.</td></tr>
<tr><td><kbd>C</kbd> / <kbd>P</kbd> / <kbd>M</kbd></td><td>Change camera, pause, mute.</td></tr>
</table>

<h2>Controls on a phone or tablet</h2>
<p>Your left thumb steers and your right thumb jumps. In the air, push the stick up or down to flip, sideways to spin and diagonally for a sideflip. Hold the jump button in the air to grab. Peak Flip works in the phone browser, no download needed.</p>

<h2>How you score points</h2>
<ul>
<li><b>Distance and speed.</b> Points come in all the time while you ride. The mountain speeds up the further you go.</li>
<li><b>Tricks.</b> Every full flip is worth 1,000 points, a sideflip 1,100 and every half spin (180&deg;) 300. Grabs add points for every moment you hold them. See the <a href="/tricks">trick list</a> for every bonus.</li>
<li><b>Landing.</b> A clean landing with your skis pointing down the hill is <b>Perfect</b>: 1.5 times the points and a burst of speed. A crooked landing is <b>Sketchy</b>: only 40% of the points and your combo ends. Landing upside down is a crash.</li>
<li><b>Stages.</b> Every kilometre in Endless is a new stage with a points bonus (1,000 times the stage number minus one), a new time of day and a harder mountain. From stage 4 rocks are solid.</li>
<li><b>Crevasses.</b> Clearing an icy crevasse pays 300 points.</li>
</ul>

<h2>Combos</h2>
<p>Tricks you land within 3 seconds of each other chain into a combo. The multiplier grows with each trick: x1.5, x2, x2.5 and so on up to x5, then x6, x7, x8, x9 and the maximum, <b>x10</b>, at a 14-trick combo. Rails, grabs and lines of kickers keep a combo alive. If you stay on the ground for more than 3 seconds the combo is banked and the multiplier starts again.</p>
<table>
<tr><th>Tricks in a row</th><th>Multiplier</th></tr>
<tr><td>1</td><td>x1</td></tr><tr><td>2</td><td>x1.5</td></tr><tr><td>3</td><td>x2</td></tr><tr><td>5</td><td>x3</td></tr>
<tr><td>9</td><td>x5</td></tr><tr><td>10</td><td>x6</td></tr><tr><td>12</td><td>x8</td></tr><tr><td>14 or more</td><td>x10</td></tr>
</table>

<h2>What ends a run</h2>
<p>Hitting a tree, landing upside down or falling into a crevasse ends the run. Rocks only slow you down in the early stages; from stage 4 they end it too. There is always a way through every section, and every jump has room to land.</p>

<h2>Coins, missions and the shop</h2>
<p>Coins lie along the slope, often in lines that show you a good path. They buy outfits, hats, skis and trails in the Item Shop, which changes every day at 00:00 UTC. You always have three missions, such as "Land 3 flips in one run". Finish them within a single run and the reward is paid when the run ends. A harder mission then takes its place.</p>

<p class="next">Next: <a href="/tricks">every trick and what it is worth</a> or <a href="/tips">tips for a higher score</a>.</p>
''')

PAGES['tricks'] = ('Peak Flip Trick List: Flips, Spins, Grabs and Points',
'Every trick in Peak Flip and what it scores: backflips, frontflips, sideflips, corks, spins, the eight ski grabs, tweaks, Perfect landings and the Pro kicker.', '''
<h1>Peak Flip trick list</h1>
<p class="lead">Every trick in Peak Flip is built from four things: flips, spins, sideflips and grabs. The game names the trick for you as you land it, for example <i>Perfect Tweaked 720 Double Backflip Japan to Indy</i>. Here is what each part means and what it is worth.</p>
<img class="shot" src="/img/peak-flip-tail-grab.jpg" alt="A skier holding a tail grab in Peak Flip" width="1400" height="788">

<h2>Base points</h2>
<table>
<tr><th>Trick</th><th>How</th><th>Points</th></tr>
<tr><td>Backflip / Frontflip</td><td>Flip key in the air, one full turn</td><td>1,000 per flip</td></tr>
<tr><td>Double, Triple, Quad, Quint</td><td>Keep flipping before you land</td><td>1,000 for each flip</td></tr>
<tr><td>Sideflip</td><td>Flip and spin together</td><td>1,100 per roll</td></tr>
<tr><td>180, 360, 540, 720 ...</td><td>Spin keys in the air</td><td>300 per half turn</td></tr>
<tr><td>Cork</td><td>A spin with a sideflip in it</td><td>Spin points plus roll points</td></tr>
<tr><td>Grab</td><td>Hold the grab key in the air</td><td>Points for every tenth of a second held</td></tr>
<tr><td>Grab chain</td><td>Switch grab in the same jump</td><td>+400 for each extra grab</td></tr>
<tr><td>Big Air</td><td>More than 1.4 seconds in the air</td><td>About 120 per second of air time</td></tr>
<tr><td>Crevasse cleared</td><td>Jump an icy crevasse</td><td>300</td></tr>
</table>

<h2>Multipliers</h2>
<table>
<tr><th>Name</th><th>When you get it</th><th>Effect</th></tr>
<tr><td>Perfect</td><td>Land straight, skis pointing downhill</td><td>x1.5 and extra speed</td></tr>
<tr><td>Sketchy</td><td>Land crooked</td><td>x0.4 and the combo ends</td></tr>
<tr><td>Tweaked</td><td>Hold one grab for more than 1 second</td><td>x1.25</td></tr>
<tr><td>Boned</td><td>Hold one grab for more than 1.8 seconds</td><td>x1.5</td></tr>
<tr><td>Pro</td><td>Take the big PRO kicker next to the normal one</td><td>x1.3</td></tr>
<tr><td>Tramp</td><td>Tricks off a bounce pad</td><td>x1.5</td></tr>
<tr><td>Switch (snowboard)</td><td>Take off riding backwards on a board</td><td>x1.25</td></tr>
<tr><td>Combo</td><td>Tricks within 3 seconds of each other</td><td>x1.5 up to x10</td></tr>
</table>

<h2>The ski grabs</h2>
<p>When you start a grab, the game picks one of eight real freestyle grabs. Tap the grab key again in the air to switch to the next one; every grab you hold long enough is added to the trick name.</p>
<ul class="cols"><li>Mute</li><li>Safety</li><li>Japan</li><li>Tail</li><li>Indy</li><li>Truck Driver</li><li>Critical</li><li>Seatbelt</li></ul>
<p>On a snowboard the grabs are Indy, Melon, Method, Stalefish, Nose, Crail, Roast Beef and Tail, and spins are called Frontside or Backside.</p>

<h2>Example: what a big trick is worth</h2>
<p>A Double Backflip with a 360 and a 1.2 second Japan grab, landed Perfect off the Pro kicker:</p>
<ul>
<li>2 flips: 2,000. 360 spin: 600. Grab: 12 &times; 70 = 840. Total 3,440.</li>
<li>Tweaked (grab over 1 s): 3,440 &times; 1.25 = 4,300.</li>
<li>Perfect: 4,300 &times; 1.5 = 6,450. Pro kicker: 6,450 &times; 1.3 = about 8,385.</li>
<li>As the 5th trick of a combo, the x3 multiplier makes it over 25,000.</li>
</ul>
<p class="next">Learn how to chain these into long combos in <a href="/tips">tips for a higher score</a>.</p>
''')

PAGES['modes'] = ('Peak Flip Game Modes: Endless, Daily Race, Off-piste and Levels',
'All the ways to play Peak Flip: the endless mountain, the daily race against ghosts, the open Off-piste mountain, hand-made levels and the double-point worlds Agartha and North Pole.', '''
<h1>Game modes and worlds</h1>
<p class="lead">Peak Flip has one main mode and several others for when you want a different challenge. All of them are free and run in the browser.</p>

<h2>Endless</h2>
<p>The main mode. Ride as far as you can on a mountain that never ends. Every kilometre is a new stage with a bonus, a new time of day (day, golden hour, night and more) and a meaner mountain: faster snow, more obstacles, and from stage 4 solid rocks. Your best Endless score goes on the global leaderboard, with all time and daily boards.</p>

<h2>Daily Race</h2>
<p>A new forest course every day at 00:00 UTC, the same for every player. Score points across all 11 checkpoints; each checkpoint you reach adds 500 points. Points rank first and your elapsed time breaks ties. You race against the ghosts of other players, so you can see exactly where they went faster.</p>

<h2>Off-piste</h2>
<p>An open mountain you can explore freely with other riders who are online at the same time. There is a lift back to the top, the weather changes between sunny, golden evening and snowstorm, and there is a chat for players aged 13 and over.</p>

<h2>Levels</h2>
<p>Twelve hand-made courses, all of them hard. One crash and you start over, rocks end the run and sketchy landings crash. Reach the finish for one star, and score enough for two or three stars. Finishing a level unlocks the next one.</p>

<h2>Special worlds: Agartha and North Pole</h2>
<p>Now and then in Endless, a cave mouth or a gate appears beside the slope. Steer into it and you leave the normal mountain for a special world for 750 metres, where every point counts double.</p>
<ul>
<li><b>Agartha</b>: an underground world of glowing crystals, rune arches and a dreamy soundtrack. Crystals replace the rocks.</li>
<li><b>North Pole</b>: decorated trees, giant presents instead of rocks, yule logs, reindeer and a sleigh crossing the sky, with sleigh bells in the music.</li>
</ul>

<h2>The Winter Pass</h2>
<p>A free reward track that fills up as you play any of the modes above. <a href="/winter-pass">Read how the Winter Pass works</a>.</p>
''')

PAGES['tips'] = ('12 Tips to Get a Higher Score in Peak Flip',
'Practical tips for Peak Flip: how to land Perfect, keep combos alive, pick the Pro kicker, use grabs for multipliers and survive past stage 4.', '''
<h1>12 tips for a higher score</h1>
<p class="lead">These tips come straight from how the game scores tricks. None of them need special skill, just practice.</p>
<ol class="tips">
<li><b>Land Perfect, every time.</b> A Perfect landing is worth 1.5 times the points and gives you speed. Stop rotating a moment before you touch the snow and let your skis line up with the hill.</li>
<li><b>Never land Sketchy to squeeze in one more spin.</b> Sketchy keeps only 40% of the points and kills the combo. One clean 360 beats a crooked 540.</li>
<li><b>Chain tricks within 3 seconds.</b> The combo multiplier only grows if the next trick comes quickly. Small hops count as tricks if you spin or grab.</li>
<li><b>Use rails to bridge gaps.</b> Rails keep a combo going between kickers. A kicker line followed by a rail is the easiest way to reach x5.</li>
<li><b>Hold grabs longer.</b> A grab held more than 1 second is Tweaked (x1.25), more than 1.8 seconds is Boned (x1.5). On big kickers, grab early and hold.</li>
<li><b>Switch grabs in the air.</b> Every extra grab in the same jump adds 400 points.</li>
<li><b>Take the Pro kicker.</b> When a normal and a big PRO kicker stand side by side, the big one pays x1.3 on everything you do off it.</li>
<li><b>Ride into the special worlds.</b> Agartha and North Pole pay double points for 750 metres. Watch for the cave or the gate and steer into it.</li>
<li><b>Follow the coins.</b> Coin lines usually trace a safe path through trees and rocks.</li>
<li><b>Get ready for stage 4.</b> From stage 4 rocks end your run. Spend the first three kilometres learning to read the slope ahead.</li>
<li><b>Do your missions on purpose.</b> Missions pay coins and Winter Pass XP. Check them before a run and go for one at a time.</li>
<li><b>Play your first run of the day.</b> The first run each day earns double Winter Pass XP.</li>
</ol>
<p class="next">See every bonus in the <a href="/tricks">trick list</a>.</p>
''')

PAGES['winter-pass'] = ('Peak Flip Winter Pass: Free Rewards for Every Run',
'The Peak Flip Winter Pass is a free 30-level reward track. Earn XP from every run and mission to unlock coins and outfits, skis and trails you cannot buy in the shop.', '''
<h1>The Winter Pass</h1>
<p class="lead">The Winter Pass is a free reward track that runs until 28 February 2027. Every run you finish earns XP, and every 400 XP is a new level with a reward. It is free for every player; there is nothing to buy.</p>

<h2>How you earn XP</h2>
<ul>
<li><b>Every run:</b> a base amount, plus XP for the distance you ride and the score you reach.</li>
<li><b>Missions:</b> +120 XP for every mission you finish in the run.</li>
<li><b>First run of the day:</b> double XP. The bonus comes back every day at 00:00 UTC.</li>
</ul>
<p>Endless, the Daily Race and Levels all count.</p>

<h2>Rewards</h2>
<p>Each level pays out the moment you reach it. Levels alternate between coins and items that are only in the pass: six outfits, five pairs of skis and six trails. The last reward, at level 30, is the Winter Champion outfit with a glowing ice grid. After level 30 every new level pays 300 coins, so your play keeps counting.</p>
<table>
<tr><th>Level</th><th>Reward</th></tr>
<tr><td>2</td><td>Snowflakes trail</td></tr><tr><td>4</td><td>Frost Edge skis</td></tr><tr><td>5</td><td>Snowdrift outfit</td></tr>
<tr><td>7</td><td>Northern Lights trail</td></tr><tr><td>10</td><td>Mountain Guide outfit</td></tr><tr><td>14</td><td>Blizzard skis</td></tr>
<tr><td>15</td><td>Peppermint outfit</td></tr><tr><td>20</td><td>Avalanche outfit</td></tr><tr><td>24</td><td>Diamond Dust skis</td></tr>
<tr><td>25</td><td>Yeti outfit</td></tr><tr><td>27</td><td>Winter Crown trail</td></tr><tr><td>30</td><td>Winter Champion outfit</td></tr>
</table>
<p>Every other level pays between 100 and 800 coins. You can see the whole track and your progress by pressing <b>Winter Pass</b> on the home screen.</p>
''')

PAGES['faq'] = ('Peak Flip FAQ: Saves, Leaderboards, Devices and More',
'Answers to common questions about Peak Flip: is it free, does it work on phones, how saves and leaderboards work, and how to change your name.', '''
<h1>Frequently asked questions</h1>
<h2>Is Peak Flip free?</h2>
<p>Yes. Every mode, the Winter Pass and the daily shop are free. Coins are earned only by playing. There is an optional "watch an ad" button for extra coins, which you never have to use.</p>
<h2>Does it work on my phone?</h2>
<p>Yes. Peak Flip runs in any modern browser on phones, tablets and computers. On touch screens you steer with your left thumb and jump with your right.</p>
<h2>Do I need an account?</h2>
<p>No. Your progress saves automatically in your browser and to the cloud, tied to this device. You pick a name the first time you want to appear on the leaderboard.</p>
<h2>How do leaderboards work?</h2>
<p>Every run is submitted automatically once you have a name. Endless has all time and daily boards, the Daily Race has its own board that resets at 00:00 UTC, and there is a board for coins.</p>
<h2>Can I change my name?</h2>
<p>Yes, any time from your profile on the home screen. Names are checked for bad words.</p>
<h2>Why did my run end when I hit a rock?</h2>
<p>From stage 4 (4 kilometres) rocks are solid. Before that they only slow you down.</p>
<h2>What is the Daily Race?</h2>
<p>A new course every day, the same for all players, with 11 checkpoints. See <a href="/modes">game modes</a>.</p>
<h2>The game is slow on my computer. What can I do?</h2>
<p>Close other tabs, make sure hardware acceleration is turned on in your browser settings, and try a smaller browser window. The game adjusts its resolution to keep the frame rate up.</p>
<h2>Is the chat safe for children?</h2>
<p>Chat is only open to players who confirm they are 13 or older, messages are filtered, and any player can mute or report another player. Read the <a href="/privacy">privacy policy</a> for what is stored.</p>
<h2>How do I contact you?</h2>
<p>See the <a href="/about">about page</a>.</p>
''')

PAGES['about'] = ('About Peak Flip',
'Peak Flip is a free browser ski game made by an independent developer in Norway. How it is made, how it makes money and how to get in touch.', '''
<h1>About Peak Flip</h1>
<p class="lead">Peak Flip is a free low-poly ski trick game made by one independent developer in Norway. It started in October 2026 with one goal: a ski game you can open in a browser tab and be flipping off a kicker within five seconds.</p>
<h2>How it is made</h2>
<p>The game is written in plain JavaScript with the three.js 3D library and runs entirely in your browser. The mountain is generated as you ride, so no two Endless runs are the same, while the Daily Race uses the same course for everyone on a given day. Leaderboards, race ghosts and cloud saves run on Supabase.</p>
<h2>How it makes money</h2>
<p>Peak Flip is paid for by ads from Google: an ad between some runs, optional ads that give coins, and ads on these guide pages. There is nothing to buy and no paid currency.</p>
<h2>What is new</h2>
<p>The game is updated regularly. See the <a href="/updates">update notes</a>.</p>
<h2>Contact</h2>
<p>Questions, bug reports or ideas: <a href="mailto:nathanielfiska@gmail.com">nathanielfiska@gmail.com</a>. If it is about your leaderboard entry or your data, include your leaderboard name.</p>
''')

PAGES['updates'] = ('Peak Flip Update Notes',
'What has changed in Peak Flip: the Winter Pass, new worlds, the Daily Race, levels, performance work and more.', '''
<h1>Update notes</h1>
<h2>26 November 2026: the Winter Pass</h2>
<ul>
<li>New: the free <a href="/winter-pass">Winter Pass</a>. 30 levels of rewards from playing, with 17 items you can only get there. The first run of every day earns double XP.</li>
<li>The results screen shows the XP from your run and anything you just unlocked.</li>
<li>New guide pages: <a href="/guide">how to play</a>, <a href="/tricks">trick list</a>, <a href="/modes">modes</a>, <a href="/tips">tips</a> and <a href="/faq">FAQ</a>.</li>
<li>The Halloween world and its items have left the mountain for the season.</li>
</ul>
<h2>27 October 2026</h2>
<ul><li>Scores are submitted the moment a run ends, and leaderboard sync retries if your connection drops.</li></ul>
<h2>26 October 2026</h2>
<ul><li>Performance pass: steadier frame rate, faster loading and a better first run for new players.</li></ul>
<h2>25 October 2026</h2>
<ul><li>A short in-run lesson for new players that you can skip. The game now runs its physics at a fixed 60 steps per second, so it plays the same on every screen.</li></ul>
<h2>23 October 2026</h2>
<ul><li>Privacy policy and a coins leaderboard.</li></ul>
<h2>19 October 2026</h2>
<ul><li>Peak Flip launches: Endless, kickers, rails, grabs, combos, coins and a live leaderboard.</li></ul>
''')

for slug, (title, desc, body) in PAGES.items():
    with open(os.path.join(ROOT, f'{slug}.html'), 'w') as f:
        f.write(page(slug, title, desc, body.strip()))

urls = ['', *PAGES.keys(), 'privacy']
with open(os.path.join(ROOT, 'sitemap.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
    for u in urls: f.write(f'  <url><loc>{SITE}/{u}</loc><lastmod>2026-11-26</lastmod></url>\n')
    f.write('</urlset>\n')
print('wrote', len(PAGES), 'pages and sitemap.xml')
