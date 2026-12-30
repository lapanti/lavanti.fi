import type { Lang } from './nav'

export interface Game {
    comment: Record<Lang, string>
    /** Lauri's own rating, out of five. */
    rating: 1 | 2 | 3 | 4 | 5
    /** Leave out for a game played to the end. */
    status?: 'playing' | 'unfinished'
    title: string
}

/**
 * Nintendo Switch games Lauri has played, oldest first. Add a new game to the end, and remove
 * `status: 'playing'` from the previous one when it is finished.
 */
export const games: Game[] = [
    {
        comment: {
            en: 'Wonderfully varied Mario gaming that brought back a lot of memories, especially of Super Mario 64.',
            fi: 'Loistavan monipuolista Mario-pelailua, herätti paljon muistoja varsinkin Super Mario 64:stä.',
            sv: 'Härligt mångsidigt Mario-spelande som väckte många minnen, särskilt av Super Mario 64.',
        },
        rating: 5,
        title: 'Super Mario Odyssey',
    },
    {
        comment: {
            en: 'The first Zelda I had played since Ocarina of Time, and afterwards I wondered why. A great story, a huge world and gorgeous scenery.',
            fi: 'Ensimmäinen Zelda, jota olen pelannut sitten Ocarina of Timen, ja tämän jälkeen ihmettelin miksen. Hieno tarina, valtava maailma ja upeat maisemat.',
            sv: 'Det första Zelda jag spelat sedan Ocarina of Time, och efteråt undrade jag varför. En fin berättelse, en enorm värld och storslagna landskap.',
        },
        rating: 5,
        title: 'The Legend of Zelda: Breath of the Wild',
    },
    {
        comment: {
            en: 'Good basic brawling fun in the spirit of XCOM.',
            fi: 'Hauskaa perusmätkimistä XCOMin hengessä.',
            sv: 'Roligt och rejält slagsmål i XCOM-anda.',
        },
        rating: 4,
        title: 'Mario + Rabbids Kingdom Battle',
    },
    {
        comment: {
            en: 'The basic idea was really good, but an endless roguelike dungeon crawl just wasn’t my thing, and I left it unfinished back then.',
            fi: 'Perusidea oli tosi hyvä, mutta loputon roguelike-luolaseikkailu ei vain ollut omin asia, ja pelaaminen jäi aikanaan kesken.',
            sv: 'Grundidén var riktigt bra, men ett oändligt roguelike-äventyr i grottor var helt enkelt inte min grej, och spelet blev på hälft.',
        },
        rating: 3,
        status: 'unfinished',
        title: 'Chocobo’s Mystery Dungeon Every Buddy!',
    },
    {
        comment: {
            en: 'One of the best Star Wars games, but the controls on the Switch are so-so. Pure nostalgia: I played it through many times on the computer back in the day.',
            fi: 'Yksi parhaita Star Wars -pelejä, mutta ohjaus Switchillä vähän niin ja näin. Täyttä nostalgiaa, pelannut läpi moneen kertaan aikanaan tietokoneella.',
            sv: 'Ett av de bästa Star Wars-spelen, men styrningen på Switch är lite si och så. Ren nostalgi, på sin tid spelade jag igenom det många gånger på datorn.',
        },
        rating: 4,
        title: 'Star Wars Jedi Knight II: Jedi Outcast',
    },
    {
        comment: {
            en: 'Asterix and Obelix is one of my favourite comics and I actively collect it these days, but this game wasn’t for me.',
            fi: 'Vaikka Asterix ja Obelix on lempisarjakuviani ja kerään niitä nykyään aktiivisesti, ei tämä peli ollut oma juttu.',
            sv: 'Asterix och Obelix hör till mina favoritserier och jag samlar aktivt på dem nuförtiden, men det här spelet var inte min grej.',
        },
        rating: 2,
        title: 'Roman Rumble in Las Vegum: Asterix & Obelix XXL 2',
    },
    {
        comment: {
            en: 'In the same league as Jedi Outcast: one of the best Star Wars games, but the controls are worse on the Switch than on the PC.',
            fi: 'Menee samaan kastiin Jedi Outcastin kanssa: parhaita Star Wars -pelejä, mutta ohjattavuus Switchillä huonompi kuin PC:llä.',
            sv: 'I samma klass som Jedi Outcast: ett av de bästa Star Wars-spelen, men styrningen är sämre på Switch än på PC.',
        },
        rating: 4,
        title: 'Star Wars Jedi Knight: Jedi Academy',
    },
    {
        comment: {
            en: 'Final Fantasy 7–9 are among the dearest memories of my childhood and youth, but somehow I never got into these ones, and it didn’t happen this time either.',
            fi: 'Final Fantasyt 7–9 ovat oman lapsuuden ja nuoruuden rakkaimpia muistoja, mutta jotenkin näihin en koskaan päässyt sisään, eikä se nytkään onnistunut.',
            sv: 'Final Fantasy 7–9 hör till de käraste minnena från min barndom och ungdom, men på något sätt kom jag aldrig in i de här, och det lyckades inte nu heller.',
        },
        rating: 3,
        title: 'Final Fantasy X/X-2 HD Remaster',
    },
    {
        comment: {
            en: 'This had such a dose of nostalgia that nothing else matters. Episode I came at just the right moment in my childhood, so the film and all its merchandise are rooted deep in my heart.',
            fi: 'Tässä oli sellainen annos nostalgiaa, että ei paremmasta väliä. Episode I osui juuri sopivaan aikaan omaa lapsuutta, joten se ja kaikki sen oheistuotteet ovat juurtuneet syvälle sydämeen.',
            sv: 'En sådan dos nostalgi att det inte kan bli bättre. Episod I kom vid precis rätt tid i min barndom, så filmen och alla dess kringprodukter är djupt rotade i hjärtat.',
        },
        rating: 5,
        title: 'Star Wars Episode I: Racer',
    },
    {
        comment: {
            en: 'Crash Team Racing was perhaps the very best game to play with friends on the first PlayStation, and Nitro-Fueled managed to be all of that on a modern console.',
            fi: 'Crash Team Racing oli ehkä kaikkein parasta kimppapelaamista, mitä ykkös-PlayStationilta löytyi, ja Nitro-Fueled onnistui olemaan kaikkea sitä, mutta modernilla konsolilla.',
            sv: 'Crash Team Racing var kanske det allra bästa man kunde spela tillsammans på första PlayStation, och Nitro-Fueled lyckades vara allt det, men på en modern konsol.',
        },
        rating: 5,
        title: 'Crash Team Racing Nitro-Fueled',
    },
    {
        comment: {
            en: 'Fun Zelda gaming and a retro-spirited adventure, but it lacked depth.',
            fi: 'Hauskaa Zeldailua ja retrohenkistä seikkailua, mutta syvyys jäi puuttumaan.',
            sv: 'Roligt Zelda-spelande och ett äventyr i retroanda, men djupet saknades.',
        },
        rating: 3,
        title: 'The Legend of Zelda: Link’s Awakening',
    },
    {
        comment: {
            en: '“Yoshiiii”, need I say more?',
            fi: '”Yoshiiii”, tarviiko muuta sanoa?',
            sv: '”Yoshiiii”, behöver man säga mer?',
        },
        rating: 5,
        title: 'Yoshi’s Crafted World',
    },
    {
        comment: {
            en: 'My first contact with the Luigi’s Mansion games, and I was sold at once. Fun, varied puzzle-solving combined with just the right amount of action.',
            fi: 'Ensimmäinen kosketus Luigi’s Mansion -peleihin, ja olin heti myyty. Hauskaa, monipuolista pulmanratkontaa yhdistettynä sopivaan annokseen toimintaa.',
            sv: 'Min första kontakt med Luigi’s Mansion-spelen, och jag var såld direkt. Rolig, mångsidig problemlösning i kombination med lagom mycket action.',
        },
        rating: 5,
        title: 'Luigi’s Mansion 3',
    },
    {
        comment: {
            en: 'The Donkey Kong games just aren’t quite my thing.',
            fi: 'Donkey Kongit eivät vain ole jotenkin se omin juttu.',
            sv: 'Donkey Kong-spelen är på något sätt bara inte riktigt min grej.',
        },
        rating: 3,
        title: 'Donkey Kong Country: Tropical Freeze',
    },
    {
        comment: {
            en: 'I tried and really wanted to like this game. The idea was lovely, but somehow games like this just aren’t quite my thing.',
            fi: 'Yritin ja halusin kovasti pitää tästä pelistä. Sen idea oli kyllä tosi kiva, mutta jotenkin tällaiset pelit eivät vain ole se omin juttu.',
            sv: 'Jag försökte och ville verkligen tycka om det här spelet. Idén var nog riktigt trevlig, men på något sätt är sådana här spel bara inte riktigt min grej.',
        },
        rating: 2,
        title: 'Animal Crossing: New Horizons',
    },
    {
        comment: {
            en: 'Mario and an RPG in the same package, say no more.',
            fi: 'Mario ja RPG samassa paketissa, say no more.',
            sv: 'Mario och RPG i samma paket, say no more.',
        },
        rating: 5,
        title: 'Paper Mario: The Origami King',
    },
    {
        comment: {
            en: 'Pure nostalgia from start to finish. Good heavens, I had forgotten how hard games used to be.',
            fi: 'Pelkkää nostalgiaa alusta loppuun. Herranen aika, kun oli unohtanut, miten vaikeita pelit ennen vanhaan olivat.',
            sv: 'Ren nostalgi från början till slut. Herregud, jag hade glömt hur svåra spelen var förr i tiden.',
        },
        rating: 5,
        title: 'Super Mario 3D All-Stars',
    },
    {
        comment: {
            en: 'Nicely tickled the void that Breath of the Wild left in my soul. Suitably mindless brawling, but it could have used a little more depth.',
            fi: 'Kutitteli sopivasti Breath of the Wildin jättämää tyhjyyttä sielussa. Sopivan aivotonta mätkimistä, mutta olisi kaivannut hieman lisää syvyyttä.',
            sv: 'Kittlade lagom den tomhet som Breath of the Wild lämnade i själen. Lagom hjärndött slagsmål, men det hade behövt lite mer djup.',
        },
        rating: 4,
        title: 'Hyrule Warriors: Age of Calamity',
    },
    {
        comment: {
            en: 'A space adventure in the spirit of Fallout 3 and New Vegas, absolutely brilliant, especially for a 100%-collect-everything person like me.',
            fi: 'Fallout 3:n ja New Vegasin hengessä tapahtuvaa avaruusseikkailua, aivan loistavaa, varsinkin tällaiselle 100%-kerään-kaiken-ihmiselle.',
            sv: 'Ett rymdäventyr i samma anda som Fallout 3 och New Vegas, helt lysande, särskilt för en sådan här 100 %-samla-allt-människa.',
        },
        rating: 5,
        title: 'The Outer Worlds',
    },
    {
        comment: { en: '😻 Classic Mario.', fi: '😻 Klassista Marioa.', sv: '😻 Klassisk Mario.' },
        rating: 5,
        title: 'Super Mario 3D World + Bowser’s Fury',
    },
    {
        comment: {
            en: 'My first contact with the Monster Hunter series. It works surprisingly well, but the controls take a lot of getting used to for someone raised on God of War-style hack and slash games.',
            fi: 'Ensimmäinen kosketus Monster Hunter -pelisarjaan. Yllättävän toimiva, mutta kontrollit vaativat paljon tottumista God of War -henkisten hack and slashien parissa kasvaneelle.',
            sv: 'Min första kontakt med Monster Hunter-serien. Överraskande välfungerande, men kontrollerna kräver mycket tillvänjning för den som vuxit upp med hack and slash-spel i stil med God of War.',
        },
        rating: 4,
        title: 'Monster Hunter Rise',
    },
    {
        comment: {
            en: 'This one hit the nostalgia of a Greek mythology fan, and hit it hard. A very solid open-world adventure in other respects too.',
            fi: 'Nyt iski Kreikan tarustoa fiilistelleen nostalgian tarpeeseen ja lujaa. Muutenkin hyvin toimivaa avoimen maailman seikkailua.',
            sv: 'Det här träffade nostalgibehovet hos en som svärmat för grekisk mytologi, och det rejält. Också i övrigt ett mycket välfungerande äventyr i öppen värld.',
        },
        rating: 4,
        title: 'Immortals Fenyx Rising',
    },
    {
        comment: {
            en: 'This game defined my pre-teen years, and I’ve probably played it more than any other game, but on the Switch without an internet connection it didn’t work that well.',
            fi: 'Tämä peli määritteli omia esiteinivuosia, ja sitä on tullut hakattua varmaan enemmän kuin mitään muuta peliä, mutta Switchillä ilman nettiä se ei kyllä toiminut niin hyvin.',
            sv: 'Det här spelet präglade mina år före tonåren, och jag har säkert spelat det mer än något annat spel, men på Switch utan nät fungerade det nog inte så bra.',
        },
        rating: 3,
        title: 'Diablo II: Resurrected',
    },
    {
        comment: {
            en: 'The same problem as with the second one: for me, playing online is essential to these games, and that worked much better on the PC.',
            fi: 'Sama ongelma kuin kakkosessa: näissä on itselle jäänyt online-pelaaminen olennaiseksi, ja se toimi PC:llä paljon paremmin.',
            sv: 'Samma problem som med tvåan: för mig har spelandet online blivit en väsentlig del av de här spelen, och det fungerade mycket bättre på PC.',
        },
        rating: 3,
        title: 'Diablo III: Eternal Collection',
    },
    {
        comment: {
            en: 'One of my favourite Star Wars games and, in my opinion, a completely underrated gem. The use of the rest of the squad in combat was especially groundbreaking.',
            fi: 'Yksi suosikeistani Star Wars -peleissä ja mielestäni täysin aliarvostettu jalokivi. Varsinkin muun joukkueen hyödyntäminen taisteluissa oli jotain uraauurtavaa.',
            sv: 'En av mina favoriter bland Star Wars-spelen och enligt mig en helt underskattad pärla. Särskilt sättet att utnyttja resten av truppen i striderna var något banbrytande.',
        },
        rating: 5,
        title: 'Star Wars: Republic Commando',
    },
    {
        comment: {
            en: 'KOTOR is one of the best games of all time, full stop.',
            fi: 'KOTOR on yksi kaikkien aikojen parhaista peleistä, piste.',
            sv: 'KOTOR är ett av de bästa spelen genom tiderna, punkt.',
        },
        rating: 5,
        title: 'Star Wars: Knights of the Old Republic',
    },
    {
        comment: {
            en: 'It didn’t quite reach the same high as Crash Team Racing, but racing games of this kind are certainly entertaining.',
            fi: 'Ihan ei päässyt yhtä kovaan fiilikseen kuin Crash Team Racingin kanssa, mutta kyllähän tämän genren rallipelit ovat viihdyttäviä.',
            sv: 'Jag kom inte riktigt upp i samma känsla som med Crash Team Racing, men visst är racingspel i den här genren underhållande.',
        },
        rating: 4,
        title: 'Mario Kart 8 Deluxe',
    },
    {
        comment: {
            en: 'It was a good game, but I should have played it before Breath of the Wild. Now the comparison was unfair.',
            fi: 'Oli kyllä hyvä peli, mutta olisi pitänyt pelata ennen Breath of the Wildia. Nyt vertailusta tuli epäreilu.',
            sv: 'Visst var det ett bra spel, men jag borde ha spelat det före Breath of the Wild. Nu blev jämförelsen orättvis.',
        },
        rating: 4,
        title: 'The Legend of Zelda: Skyward Sword HD',
    },
    {
        comment: {
            en: 'A brilliant way to pass the time solving puzzles, not to be taken too seriously.',
            fi: 'Loistavaa ajanvietettä pulmien ratkomisessa, ei pidä ottaa liian vakavasti.',
            sv: 'Ett lysande tidsfördriv med problemlösning, ska inte tas på för stort allvar.',
        },
        rating: 5,
        title: 'Captain Toad: Treasure Tracker',
    },
    {
        comment: {
            en: 'I once tried to play the first Witcher, which felt too clunky somehow, but now I fell for this world completely. I can’t wait for the next one!',
            fi: 'Aikanaan yritin pelata ensimmäistä Witcheriä, joka jäi jotenkin liian tönköksi, mutta nyt hurahdin kyllä maailmaan täysillä. Seuraavaa osaa en malta odottaa!',
            sv: 'På sin tid försökte jag spela det första Witcher, som på något sätt kändes för klumpigt, men nu föll jag pladask för den här världen. Jag kan knappt vänta på nästa del!',
        },
        rating: 5,
        title: 'The Witcher 3: Wild Hunt',
    },
    {
        comment: {
            en: 'LEGO games are brilliant brain-off entertainment, and combined with my favourite universe this was as good as it gets.',
            fi: 'LEGO-pelit ovat aivan loistavaa aivovapaata viihdettä, ja yhdistettynä omaan suosikkiuniversumiin tämä oli mitä loistavin pläjäys.',
            sv: 'LEGO-spel är helt lysande hjärnfri underhållning, och i kombination med mitt favorituniversum var det här en riktig fullträff.',
        },
        rating: 5,
        title: 'LEGO Star Wars: The Skywalker Saga',
    },
    {
        comment: {
            en: 'This lovable pink placeholder is one of the funniest oddities in the world of games, and doesn’t take itself too seriously.',
            fi: 'Tämä rakastettava vaaleanpunainen placeholder on kyllä yksi pelimaailman hauskimmista eriskummallisuuksista, eikä ota itseään liian vakavasti.',
            sv: 'Den här älskvärda rosa placeholdern är nog en av spelvärldens roligaste underligheter, och tar inte sig själv på för stort allvar.',
        },
        rating: 4,
        title: 'Kirby and the Forgotten Land',
    },
    {
        comment: {
            en: 'Perhaps the only game that is better than KOTOR (I haven’t yet decided which of the two is better), but since the missing parts never came to the Switch, I have to take off points.',
            fi: 'Ehkä ainoa peli, joka on parempi kuin KOTOR (en ole vielä päättänyt, kumpi osa on parempi), mutta kun Switchille ei koskaan tullut puuttuvia osia, on pakko laskea pisteitä.',
            sv: 'Kanske det enda spelet som är bättre än KOTOR (jag har inte ännu bestämt vilkendera delen som är bättre), men eftersom de saknade delarna aldrig kom till Switch måste jag dra av poäng.',
        },
        rating: 4,
        title: 'Star Wars: Knights of the Old Republic II',
    },
    {
        comment: {
            en: 'Quite fun brawling in the spirit of its time (a lot of games in this genre came out within a short period back then), but not among the best of its kind.',
            fi: 'Sinällään ihan hauskaa mätkimistä oman aikansa hengessä (silloin tuli muuten lyhyessä ajassa paljon näitä saman genren pelejä), mutta ei edusta alansa parhaimmistoa.',
            sv: 'I och för sig helt roligt slagsmål i sin tids anda (då kom det för övrigt många spel i samma genre på kort tid), men det hör inte till de bästa i sitt slag.',
        },
        rating: 3,
        title: 'Star Wars: The Force Unleashed',
    },
    {
        comment: {
            en: 'Somehow I had never got into the Civilization series before, but now I made up for it with interest. A brilliant game!',
            fi: 'En ole jotenkin koskaan ennen päässyt kiinni Civilization-pelisarjaan, mutta nyt otin sitten senkin edestä kiinni. Loistava peli!',
            sv: 'På något sätt hade jag aldrig tidigare kommit in i Civilization-serien, men nu tog jag igen det med råge. Ett lysande spel!',
        },
        rating: 5,
        title: 'Sid Meier’s Civilization VI',
    },
    {
        comment: {
            en: 'Rayman has never quite been my series, but this was very entertaining, especially with headphones on.',
            fi: 'Rayman ei ole koskaan ollut omin pelisarja, mutta tämä oli kyllä hyvin viihdyttävä, varsinkin kuulokkeet korvilla.',
            sv: 'Rayman har aldrig riktigt varit min spelserie, men det här var nog mycket underhållande, särskilt med hörlurar på.',
        },
        rating: 4,
        title: 'Rayman Legends: Definitive Edition',
    },
    {
        comment: {
            en: 'A very fine sequel to the first one.',
            fi: 'Oikein oivallinen jatko ykkösosalle.',
            sv: 'En riktigt utmärkt fortsättning på första delen.',
        },
        rating: 4,
        title: 'Mario + Rabbids Sparks of Hope',
    },
    {
        comment: {
            en: 'Tickled my nostalgia glands very nicely, but what a hard game it was to play on the Switch.',
            fi: 'Kutkutteli omia nostalgianystyröitä oikein mainiosti, mutta olipa vaikea peli Switchillä pelattaessa.',
            sv: 'Kittlade mina nostalgikörtlar alldeles utmärkt, men oj vad svårt det var att spela på Switch.',
        },
        rating: 4,
        title: 'Star Wars: Battlefront Classic Collection',
    },
    {
        comment: {
            en: 'One of my favourite games of all time. When I was young we had a rarer console at home, the PSP, and this was one of its best games. The Switch port worked brilliantly, and the tears did flow at the end of the story.',
            fi: 'Yksi kaikkien aikojen lempipeleistäni. Meillä kun oli kotona harvinaisempi konsoli PSP, kun olin nuori, ja tämä oli yksi sen parhaista peleistä. Porttaus Switchille toimi loistavasti, ja kyllä oli tarinan lopussa kyynelkanavat auki.',
            sv: 'Ett av mina favoritspel genom tiderna. När jag var ung hade vi en ovanligare konsol hemma, PSP, och det här var ett av dess bästa spel. Porteringen till Switch fungerade lysande, och nog rann tårarna i slutet av berättelsen.',
        },
        rating: 5,
        title: 'Crisis Core: Final Fantasy VII Reunion',
    },
    {
        comment: {
            en: 'More of that reliable Kirby fun.',
            fi: 'Lisää taattua Kirbyilyä.',
            sv: 'Mera pålitligt Kirby-spelande.',
        },
        rating: 4,
        title: 'Kirby’s Return to Dream Land Deluxe',
    },
    {
        comment: {
            en: 'A really fun and entertaining dose of strategy.',
            fi: 'Oikein hauska ja viihdyttävä strategiapläjäys.',
            sv: 'En riktigt rolig och underhållande dos strategi.',
        },
        rating: 4,
        title: 'Advance Wars 1+2: Re-Boot Camp',
    },
    {
        comment: {
            en: 'A really good game, but somehow it still lost to Breath of the Wild. The constant building didn’t excite me all that much.',
            fi: 'Todella hyvä peli, mutta silti hävisi jotenkin Breath of the Wildille. Itseä ei jatkuva rakentelu ihan hirveästi innostanut.',
            sv: 'Ett riktigt bra spel, men ändå förlorade det på något sätt mot Breath of the Wild. Det ständiga byggandet lockade mig inte så förfärligt mycket.',
        },
        rating: 4,
        title: 'The Legend of Zelda: Tears of the Kingdom',
    },
    {
        comment: {
            en: 'A fun and entertaining Mario adventure.',
            fi: 'Hauska ja viihdyttävä Mario-seikkailu.',
            sv: 'Ett roligt och underhållande Mario-äventyr.',
        },
        rating: 4,
        title: 'Super Mario Bros. Wonder',
    },
    {
        comment: {
            en: 'A brilliant combination of Mario and RPG. The only minus is that the game is already old and could do with a bolder overhaul.',
            fi: 'Aivan loistava yhdistelmä Marioa ja RPG:tä. Ainoa miinus tulee siitä, että peli on jo vanha ja kaipaisi rajumpaa uudistamista.',
            sv: 'En helt lysande kombination av Mario och RPG. Det enda minuset är att spelet redan är gammalt och skulle behöva en rejälare förnyelse.',
        },
        rating: 4,
        title: 'Super Mario RPG',
    },
    {
        comment: { en: 'A fun way to pass the time.', fi: 'Hauskaa ajanvietettä.', sv: 'Ett roligt tidsfördriv.' },
        rating: 4,
        title: 'Mario vs. Donkey Kong',
    },
    {
        comment: {
            en: 'A very entertaining adventure, but too short.',
            fi: 'Erittäin viihdyttävä seikkailu, mutta turhan lyhyt.',
            sv: 'Ett mycket underhållande äventyr, men onödigt kort.',
        },
        rating: 5,
        title: 'Princess Peach: Showtime!',
    },
    {
        comment: {
            en: 'The only minus is that I played the third one first, so the more limited abilities in this one bothered me, but an excellent game.',
            fi: 'Ainoa miinus tulee siitä, että pelasin ensin kolmososan, jonka jälkeen kakkosen rajallisemmat kyvyt häiritsivät, mutta erinomainen pläjäys.',
            sv: 'Det enda minuset är att jag spelade trean först, varefter tvåans mer begränsade förmågor störde, men ett utmärkt spel.',
        },
        rating: 4,
        title: 'Luigi’s Mansion 2 HD',
    },
    {
        comment: {
            en: 'The Paper Marios really are among the best Marios.',
            fi: 'Paperi-Mariot ovat kyllä Marioiden parhaimmistoa.',
            sv: 'Paper Mario-spelen hör nog till de bästa Mario-spelen.',
        },
        rating: 5,
        title: 'Paper Mario: The Thousand-Year Door',
    },
    {
        comment: {
            en: 'Still unfinished, and I’m not sure I’ll ever play it to the end. Somehow they managed to combine the worst sides of Tears of the Kingdom and Link’s Awakening.',
            fi: 'Vieläkin kesken, enkä ole varma, pelaanko koskaan loppuun. Jotenkin on onnistuttu yhdistämään Tears of the Kingdomin ja Link’s Awakeningin huonoimmat puolet.',
            sv: 'Fortfarande på hälft, och jag är inte säker på att jag någonsin spelar det till slut. På något sätt har man lyckats kombinera de sämsta sidorna av Tears of the Kingdom och Link’s Awakening.',
        },
        rating: 2,
        status: 'unfinished',
        title: 'The Legend of Zelda: Echoes of Wisdom',
    },
    {
        comment: {
            en: 'Brilliant LEGO entertainment. What hurt it most was that I have never played the actual Horizon series.',
            fi: 'Loistavaa LEGO-viihdettä, kärsi eniten siitä, etten ole koskaan pelannut oikeaa Horizon-sarjaa.',
            sv: 'Lysande LEGO-underhållning, som led mest av att jag aldrig har spelat den riktiga Horizon-serien.',
        },
        rating: 4,
        title: 'LEGO Horizon Adventures',
    },
    {
        comment: {
            en: 'Still in progress, but a fun, different take on Mario.',
            fi: 'Vielä kesken, mutta hauska, erilainen lähestyminen Marioon.',
            sv: 'Ännu på hälft, men ett roligt, annorlunda grepp om Mario.',
        },
        rating: 4,
        status: 'playing',
        title: 'Mario & Luigi: Brothership',
    },
]
