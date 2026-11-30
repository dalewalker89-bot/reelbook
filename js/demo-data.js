/* Demo data for trying the app before the backend exists.
   Films and casts are real; TMDB ratings and everyone's scores are made up. */
(function () {
  const pid = name => 800000 + (U.hash(name) % 99999);
  const cast = list => list.map((c, i) => ({ id: pid(c[0]), name: c[0], character: c[1] || '', order: i }));

  const F = (id, title, year, runtime, genres, director, castList, rating) => ({
    tmdbId: 900000 + id, title, year, releaseDate: year + '-01-01', poster: '', backdrop: '',
    runtime, genres, director, cast: cast(castList), tmdbRating: rating, tmdbVotes: 1800, fetchedAt: ''
  });

  const films = [
    F(1, 'Sinners', 2025, 137, 'Horror, Drama, Music', 'Ryan Coogler',
      [['Michael B. Jordan', 'Smoke / Stack'], ['Hailee Steinfeld', 'Mary'], ['Miles Caton', 'Sammie'], ['Jack O\'Connell', 'Remmick'], ['Wunmi Mosaku', 'Annie'], ['Delroy Lindo', 'Delta Slim']], 7.6),
    F(2, 'One Battle After Another', 2025, 161, 'Action, Thriller, Comedy', 'Paul Thomas Anderson',
      [['Leonardo DiCaprio', 'Bob Ferguson'], ['Sean Penn', 'Col. Steven J. Lockjaw'], ['Benicio del Toro', 'Sergio St. Carlos'], ['Teyana Taylor', 'Perfidia Beverly Hills'], ['Chase Infiniti', 'Willa'], ['Regina Hall', '']], 7.6),
    F(3, 'Weapons', 2025, 128, 'Horror, Mystery', 'Zach Cregger',
      [['Julia Garner', 'Justine'], ['Josh Brolin', 'Archer'], ['Alden Ehrenreich', 'Paul'], ['Austin Abrams', 'James'], ['Benedict Wong', 'Marcus'], ['Amy Madigan', 'Gladys']], 7.5),
    F(4, 'F1', 2025, 155, 'Action, Drama', 'Joseph Kosinski',
      [['Brad Pitt', 'Sonny Hayes'], ['Damson Idris', 'Joshua Pearce'], ['Kerry Condon', 'Kate'], ['Javier Bardem', 'Ruben']], 7.8),
    F(5, 'Superman', 2025, 129, 'Action, Science Fiction', 'James Gunn',
      [['David Corenswet', 'Superman'], ['Rachel Brosnahan', 'Lois Lane'], ['Nicholas Hoult', 'Lex Luthor'], ['Edi Gathegi', 'Mister Terrific']], 7.4),
    F(6, 'Materialists', 2025, 116, 'Romance, Drama', 'Celine Song',
      [['Dakota Johnson', 'Lucy'], ['Chris Evans', 'John'], ['Pedro Pascal', 'Harry']], 6.5),
    F(7, 'Wicked: For Good', 2025, 137, 'Fantasy, Musical', 'Jon M. Chu',
      [['Cynthia Erivo', 'Elphaba'], ['Ariana Grande', 'Glinda'], ['Jonathan Bailey', 'Fiyero'], ['Michelle Yeoh', 'Madame Morrible'], ['Jeff Goldblum', 'The Wizard']], 6.9),
    F(8, 'Bugonia', 2025, 117, 'Comedy, Science Fiction', 'Yorgos Lanthimos',
      [['Emma Stone', 'Michelle'], ['Jesse Plemons', 'Teddy'], ['Aidan Delbis', 'Don']], 7.3),
    F(9, '28 Years Later', 2025, 115, 'Horror, Thriller', 'Danny Boyle',
      [['Alfie Williams', 'Spike'], ['Jodie Comer', 'Isla'], ['Aaron Taylor-Johnson', 'Jamie'], ['Ralph Fiennes', 'Dr Kelson']], 6.9),
    F(10, 'Frankenstein', 2025, 150, 'Drama, Horror, Fantasy', 'Guillermo del Toro',
      [['Oscar Isaac', 'Victor Frankenstein'], ['Jacob Elordi', 'The Creature'], ['Mia Goth', 'Elizabeth'], ['Christoph Waltz', 'Harlander']], 7.8),
    F(11, 'Hamnet', 2025, 125, 'Drama, History', 'Chloé Zhao',
      [['Jessie Buckley', 'Agnes'], ['Paul Mescal', 'William Shakespeare'], ['Emily Watson', 'Mary'], ['Joe Alwyn', 'Bartholomew']], 7.9),
    F(12, 'The Naked Gun', 2025, 85, 'Comedy, Crime', 'Akiva Schaffer',
      [['Liam Neeson', 'Frank Drebin Jr.'], ['Pamela Anderson', 'Beth'], ['Paul Walter Hauser', 'Ed Hocken Jr.'], ['Danny Huston', 'Richard Cane']], 6.6),
    F(13, 'Jurassic World Rebirth', 2025, 133, 'Action, Adventure', 'Gareth Edwards',
      [['Scarlett Johansson', 'Zora Bennett'], ['Mahershala Ali', 'Duncan Kincaid'], ['Jonathan Bailey', 'Dr Henry Loomis'], ['Rupert Friend', 'Martin Krebs']], 6.3),
    F(14, 'Snow White', 2025, 109, 'Family, Fantasy', 'Marc Webb',
      [['Rachel Zegler', 'Snow White'], ['Gal Gadot', 'The Evil Queen'], ['Andrew Burnap', 'Jonathan']], 4.4),
    F(15, 'Tron: Ares', 2025, 119, 'Science Fiction, Action', 'Joachim Rønning',
      [['Jared Leto', 'Ares'], ['Greta Lee', 'Eve Kim'], ['Evan Peters', 'Julian Dillinger'], ['Jodie Turner-Smith', 'Athena'], ['Jeff Bridges', 'Kevin Flynn']], 6.4),
    F(16, 'The Smashing Machine', 2025, 123, 'Drama', 'Benny Safdie',
      [['Dwayne Johnson', 'Mark Kerr'], ['Emily Blunt', 'Dawn Staples']], 6.4),
    F(17, 'Wake Up Dead Man: A Knives Out Mystery', 2025, 144, 'Mystery, Comedy', 'Rian Johnson',
      [['Daniel Craig', 'Benoit Blanc'], ['Josh O\'Connor', 'Jud Duplenticy'], ['Glenn Close', ''], ['Josh Brolin', ''], ['Mila Kunis', '']], 7.5),
    F(18, 'Marty Supreme', 2025, 149, 'Drama, Comedy', 'Josh Safdie',
      [['Timothée Chalamet', 'Marty Mauser'], ['Gwyneth Paltrow', ''], ['Odessa A\'zion', ''], ['Kevin O\'Leary', '']], 7.6),
    F(19, 'Avatar: Fire and Ash', 2025, 197, 'Science Fiction, Adventure', 'James Cameron',
      [['Sam Worthington', 'Jake Sully'], ['Zoe Saldaña', 'Neytiri'], ['Sigourney Weaver', 'Kiri'], ['Stephen Lang', 'Quaritch'], ['Oona Chaplin', 'Varang']], 7.3),
    F(20, 'Project Hail Mary', 2026, 156, 'Science Fiction, Adventure', 'Phil Lord & Christopher Miller',
      [['Ryan Gosling', 'Ryland Grace'], ['Sandra Hüller', 'Eva Stratt']], 8.0),
    F(21, 'The Devil Wears Prada 2', 2026, 119, 'Comedy, Drama', 'David Frankel',
      [['Meryl Streep', 'Miranda Priestly'], ['Anne Hathaway', 'Andy Sachs'], ['Emily Blunt', 'Emily Charlton'], ['Stanley Tucci', 'Nigel']], 6.9),
    F(22, 'The Odyssey', 2026, 165, 'Adventure, Fantasy', 'Christopher Nolan',
      [['Matt Damon', 'Odysseus'], ['Tom Holland', ''], ['Anne Hathaway', ''], ['Zendaya', ''], ['Lupita Nyong\'o', ''], ['Robert Pattinson', '']], 7.9),
    F(23, 'Anora', 2024, 139, 'Comedy, Drama, Romance', 'Sean Baker',
      [['Mikey Madison', 'Ani'], ['Mark Eydelshteyn', 'Vanya'], ['Yura Borisov', 'Igor']], 7.0),
    F(24, 'Conclave', 2024, 120, 'Drama, Mystery', 'Edward Berger',
      [['Ralph Fiennes', 'Cardinal Lawrence'], ['Stanley Tucci', 'Cardinal Bellini'], ['John Lithgow', 'Cardinal Tremblay'], ['Isabella Rossellini', 'Sister Agnes']], 7.1),
    // in the search catalogue but not logged yet
    F(25, 'Paddington in Peru', 2024, 106, 'Family, Comedy, Adventure', 'Dougal Wilson',
      [['Ben Whishaw', 'Paddington (voice)'], ['Hugh Bonneville', 'Henry Brown'], ['Emily Mortimer', 'Mary Brown'], ['Olivia Colman', 'The Reverend Mother']], 7.0),
    F(26, 'The Substance', 2024, 141, 'Horror, Science Fiction', 'Coralie Fargeat',
      [['Demi Moore', 'Elisabeth'], ['Margaret Qualley', 'Sue'], ['Dennis Quaid', 'Harvey']], 7.1),
    F(27, 'Mickey 17', 2025, 137, 'Science Fiction, Comedy', 'Bong Joon Ho',
      [['Robert Pattinson', 'Mickey Barnes'], ['Naomi Ackie', 'Nasha'], ['Steven Yeun', 'Timo'], ['Toni Collette', 'Ylfa'], ['Mark Ruffalo', 'Kenneth Marshall']], 6.9),
    F(28, 'Paddington', 2014, 95, 'Family, Comedy', 'Paul King',
      [['Ben Whishaw', 'Paddington (voice)'], ['Hugh Bonneville', 'Henry Brown'], ['Sally Hawkins', 'Mary Brown'], ['Nicole Kidman', 'Millicent']], 7.2)
  ];

  const members = [
    { id: 'm-ellie', name: 'Ellie', color: 'rose', createdAt: '2025-11-01T10:00:00Z' },
    { id: 'm-rach', name: 'Rach', color: 'mint', createdAt: '2025-11-01T10:05:00Z' },
    { id: 'm-sam', name: 'Sam', color: 'buff', createdAt: '2025-11-02T19:00:00Z' }
  ];

  // [film, who, date, score, venue, notes, rewatch]
  const E = [
    [7, 'ellie', '2025-11-23', 8.5, 'cinema', 'Glinda carried. Not as good as part one but the last twenty minutes got me.'],
    [7, 'rach', '2025-11-23', 7.5, 'cinema', 'Bit long. Ariana is unreal though.'],
    [17, 'ellie', '2025-12-14', 8, 'home', 'Blanc in a church. Love it.'],
    [17, 'rach', '2025-12-14', 8.5, 'home', ''],
    [19, 'ellie', '2025-12-21', 6, 'cinema', 'Gorgeous. Fell asleep for a bit around hour two.'],
    [19, 'rach', '2025-12-21', 5.5, 'cinema', 'Three hours of blue people. Again.'],
    [19, 'sam', '2025-12-27', 8, 'cinema', 'IMAX 3D, worth it.'],
    [18, 'ellie', '2025-12-28', 5, 'cinema', 'Couldn\'t stand him. That\'s the point, but still.'],
    [18, 'rach', '2025-12-28', 9, 'cinema', 'Chalamet\'s best. Stressful in the best way.'],

    [11, 'ellie', '2026-01-11', 10, 'cinema', 'Sobbed. Jessie Buckley should win everything.'],
    [11, 'rach', '2026-01-11', 8.5, 'cinema', 'Beautiful, but I was braced the whole time.'],
    [10, 'ellie', '2026-01-18', 8, 'home', 'Elordi\'s creature broke my heart.'],
    [10, 'rach', '2026-01-25', 7, 'home', 'Gorgeous sets, dragged in the middle.'],
    [1, 'ellie', '2026-02-01', 9.5, 'home', 'The juke joint scene. Rewound it twice.'],
    [1, 'rach', '2026-02-01', 9, 'home', 'Didn\'t expect vampires. Didn\'t expect to love it.'],
    [1, 'sam', '2026-02-08', 9, 'home', 'Michael B. Jordan times two.'],
    [8, 'ellie', '2026-02-15', 9, 'home', 'Unhinged. Emma Stone shaved her head for this, respect.'],
    [8, 'rach', '2026-02-15', 3.5, 'home', 'No. Just no. The ending ruined it for me.'],
    [2, 'ellie', '2026-02-22', 9, 'home', 'Sean Penn is terrifying.'],
    [2, 'sam', '2026-02-28', 9.5, 'home', 'Best thing I\'ve seen in years.'],
    [2, 'rach', '2026-03-01', 8.5, 'home', 'The car chase over the hills!'],
    [14, 'ellie', '2026-03-08', 3, 'home', 'Why did we do this to ourselves.'],
    [14, 'rach', '2026-03-08', 4.5, 'home', 'Rachel Zegler deserved better.'],
    [20, 'ellie', '2026-03-22', 9, 'cinema', 'Rocky!!! Cried at a rock.'],
    [20, 'rach', '2026-03-22', 9.5, 'cinema', 'Fist my bump.'],
    [20, 'sam', '2026-03-28', 8.5, 'cinema', ''],
    [12, 'ellie', '2026-04-05', 8.5, 'home', 'Did not expect to laugh this much at Liam Neeson.'],
    [12, 'rach', '2026-04-05', 8, 'home', 'The snowman bit.'],
    [3, 'ellie', '2026-04-12', 9.5, 'home', 'Aunt Gladys will haunt me forever.'],
    [3, 'rach', '2026-04-12', 6, 'home', 'Too scary. Watched half of it through my fingers.'],
    [6, 'ellie', '2026-04-26', 6.5, 'home', 'Wanted more Pedro.'],
    [6, 'rach', '2026-04-26', 7, 'home', ''],
    [21, 'ellie', '2026-05-03', 7.5, 'cinema', 'Miranda is back and nothing else matters.'],
    [21, 'rach', '2026-05-03', 8, 'cinema', 'Emily Blunt steals it again.'],
    [4, 'sam', '2026-05-17', 8, 'home', 'Loud and dumb and great.'],
    [4, 'ellie', '2026-05-24', 6, 'home', 'Brad Pitt in a car for two and a half hours. Fine.'],
    [5, 'ellie', '2026-06-07', 7.5, 'home', 'Krypto is the best character.'],
    [5, 'rach', '2026-06-07', 7, 'home', ''],
    [13, 'ellie', '2026-06-14', 5, 'home', 'The dinosaurs were the least interesting thing in it.'],
    [13, 'rach', '2026-06-14', 6, 'home', ''],
    [16, 'rach', '2026-06-21', 7.5, 'home', 'The Rock can actually act?!'],
    [16, 'ellie', '2026-06-28', 7, 'home', ''],
    [22, 'ellie', '2026-07-17', 9, 'cinema', 'IMAX 70mm. The sea scenes, my god.'],
    [22, 'sam', '2026-07-17', 9.5, 'cinema', 'Nolan doesn\'t miss.'],
    [22, 'rach', '2026-07-18', 8, 'cinema', 'Long but epic.'],
    [9, 'ellie', '2026-08-02', 8, 'home', 'Ralph Fiennes and his bone temple.'],
    [9, 'rach', '2026-08-02', 7, 'home', 'That ending though?'],
    [15, 'ellie', '2026-08-16', 4, 'home', 'Lovely lights, no plot.'],
    [15, 'rach', '2026-08-16', 6.5, 'home', 'Soundtrack is great.'],
    [15, 'sam', '2026-08-20', 5, 'home', ''],
    [1, 'ellie', '2026-09-13', 10, 'home', 'Even better the second time.', true],
    [23, 'ellie', '2026-10-04', 7.5, 'home', 'Funnier than I expected.'],
    [23, 'rach', '2026-10-04', 8, 'home', ''],
    [24, 'rach', '2026-10-18', 9, 'home', 'Popes being messy. Loved it.'],
    [24, 'ellie', '2026-10-18', 8.5, 'home', 'The turtle.']
  ];

  const entries = E.map((e, i) => ({
    id: 'demo-' + (i + 1),
    userId: 'm-' + e[1],
    tmdbId: 900000 + e[0],
    watchedDate: e[2],
    score: e[3],
    notes: e[5] || '',
    venue: e[4],
    rewatch: !!e[6],
    createdAt: e[2] + 'T21:00:00Z',
    updatedAt: e[2] + 'T21:00:00Z'
  }));

  // Two groups: Ellie is in both, so her entries count in each without logging twice.
  const groups = [
    { id: 'g-sisters', name: 'The Sisters', joinKey: 'SISTERS1', ownerId: 'm-ellie', createdAt: '2025-11-01T10:00:00Z',
      settings: { showName: 'The Reelies', razzieName: 'The Razzle', votingOpen: 'true' } },
    { id: 'g-friday', name: 'Film Friday', joinKey: 'FRIDAY22', ownerId: 'm-sam', createdAt: '2025-11-02T19:00:00Z',
      settings: { showName: 'The Fridays', razzieName: 'The Stinker', votingOpen: 'true' } }
  ];
  const memberships = [
    { id: 'g-sisters|m-ellie', groupId: 'g-sisters', userId: 'm-ellie', role: 'owner', joinedAt: '2025-11-01T10:00:00Z' },
    { id: 'g-sisters|m-rach', groupId: 'g-sisters', userId: 'm-rach', role: 'member', joinedAt: '2025-11-01T10:05:00Z' },
    { id: 'g-friday|m-sam', groupId: 'g-friday', userId: 'm-sam', role: 'owner', joinedAt: '2025-11-02T19:00:00Z' },
    { id: 'g-friday|m-ellie', groupId: 'g-friday', userId: 'm-ellie', role: 'member', joinedAt: '2025-11-02T19:10:00Z' }
  ];

  const votes = [
    { id: 'g-friday|2026|best-picture|m-sam', groupId: 'g-friday', year: 2026, category: 'best-picture', voterId: 'm-sam', nomineeKey: 'f900002', updatedAt: '' },
    { id: 'g-sisters|2026|best-picture|m-rach', groupId: 'g-sisters', year: 2026, category: 'best-picture', voterId: 'm-rach', nomineeKey: 'f900020', updatedAt: '' }
  ];

  window.DEMO_DATA = {
    users: members,
    groups,
    memberships,
    films: films.filter(f => entries.some(e => e.tmdbId === f.tmdbId)),
    catalogue: films,
    entries,
    votes
  };
})();
