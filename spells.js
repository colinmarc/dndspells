var CLASSES = ['Artificer', 'Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard'];

var EDITIONS = {
  '2014': {excludeSources: ['XPHB', 'WoW'], classSources: ['PHB', 'TCE'], preferReprints: false},
  '2024': {excludeSources: ['WoW'], classSources: ['XPHB', 'EFA'], preferReprints: true},
};

var SCHOOLS = {
  A: 'Abjuration', C: 'Conjuration', D: 'Divination', E: 'Enchantment', I: 'Illusion',
  N: 'Necromancy', P: 'Psionic', T: 'Transmutation', V: 'Evocation',
};

function escapeHTML(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function renderTag(_, tag, body) {
  var p = body.split('|');
  switch (tag) {
    case 'b': case 'bold': return '<b>' + p[0] + '</b>';
    case 'i': case 'italic': return '<i>' + p[0] + '</i>';
    case 'dc': return 'DC ' + p[0];
    case 'hit': case 'd20': return p[1] || (p[0][0] === '-' || p[0][0] === '+' ? p[0] : '+' + p[0]);
    case 'chance': return p[1] || p[0] + ' percent';
    case 'dice': case 'damage': case 'autodice': return p[1] || p[0];
    case 'scaledamage': case 'scaledice': return p[2] || p[0];
    case 'quickref': return p[4] || p[0];
    case 'classFeature': return p[5] || p[0];
    case 'subclassFeature': return p[7] || p[0];
    case 'filter': case 'link': case 'note': return p[0];
    default: return p[2] || p[0];
  }
}

function renderText(s) {
  s = escapeHTML(s);
  for (var prev; prev !== s;) {
    prev = s;
    s = s.replace(/\{@(\w+) ?([^{}]*)\}/g, renderTag);
  }
  return s;
}

function renderInline(e) {
  return renderEntry(e).replace(/^<p>([\s\S]*)<\/p>$/, '$1');
}

function renderEntries(entries) {
  return entries.map(renderEntry).join('');
}

function renderEntry(e) {
  if (typeof e === 'string') return '<p>' + renderText(e) + '</p>';

  switch (e.type) {
    case 'list':
      return '<ul>' + e.items.map(i => '<li>' + renderInline(i) + '</li>').join('') + '</ul>';
    case 'table':
      return '<table>' +
        (e.caption ? '<caption>' + renderText(e.caption) + '</caption>' : '') +
        '<tr>' + (e.colLabels || []).map(l => '<th>' + renderText(l) + '</th>').join('') + '</tr>' +
        e.rows.map(r => '<tr>' + r.map(c => '<td>' + renderCell(c) + '</td>').join('') + '</tr>').join('') +
        '</table>';
    case 'quote':
      return '<blockquote>' + renderEntries(e.entries) + (e.by ? '<p>&mdash; ' + renderText(e.by) + '</p>' : '') + '</blockquote>';
  }

  var html = e.entries ? renderEntries(e.entries) : e.entry ? renderEntry(e.entry) : '';
  if (!e.name) return html;

  var name = '<b><i>' + renderText(e.name) + '.</i></b> ';
  return html.indexOf('<p>') === 0 ? '<p>' + name + html.substring(3) : '<p>' + name + '</p>' + html;
}

function renderCell(c) {
  if (c.roll) return c.roll.exact !== undefined ? '' + c.roll.exact : c.roll.min + '&ndash;' + c.roll.max;
  return renderInline(c);
}

function plural(n, unit) {
  return n + ' ' + unit + (n === 1 ? '' : 's');
}

function formatTime(times) {
  return times.map(function(t) {
    var s = plural(t.number, t.unit === 'bonus' ? 'bonus action' : t.unit);
    return t.condition ? s + ', ' + renderText(t.condition) : s;
  }).join(' or ');
}

function formatRange(r) {
  var d = r.distance || {};

  if (r.type === 'special') return 'Special';
  if (r.type === 'point') {
    if (d.amount === undefined) return d.type[0].toUpperCase() + d.type.substring(1);
    return d.amount === 1 ? '1 ' + d.type.replace(/s$/, '') : d.amount + ' ' + d.type;
  }

  var unit = d.type === 'miles' ? 'mile' : 'foot',
      radius = ['sphere', 'hemisphere', 'cylinder'].indexOf(r.type) !== -1 ? '-radius' : '';
  return `Self (${d.amount}-${unit}${radius} ${r.type})`;
}

function formatDuration(durations) {
  var ends = {dispel: 'dispelled', trigger: 'triggered', discharge: 'discharged'};

  return durations.map(function(d) {
    switch (d.type) {
      case 'instant':
        return 'Instantaneous';
      case 'timed':
        var s = plural(d.duration.amount, d.duration.type);
        if (d.concentration) return 'Concentration, up to ' + s;
        return d.duration.upTo ? 'Up to ' + s : s;
      case 'permanent':
        return d.ends ? 'Until ' + d.ends.map(e => ends[e] || e).join(' or ') : 'Permanent';
      default:
        return 'Special';
    }
  }).join(' or ');
}

function ordinal(n) {
  return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
}

function spellKey(name, source) {
  return (name + '|' + source).toLowerCase();
}

function normalizeSpell(sp, id, sources) {
  var info = (sources[sp.source] || {})[sp.name] || {},
      classes = [],
      c = sp.components,
      m = c.m,
      ritual = !!(sp.meta && sp.meta.ritual);

  (info.class || []).concat(info.classVariant || []).forEach(function(cl) {
    if (CLASSES.indexOf(cl.name) !== -1 && classes.indexOf(cl.name) === -1)
      classes.push(cl.name);
  });
  classes.sort();

  return {
    id: id,
    name: sp.name,
    source: sp.source,
    page: sp.page,
    level: sp.level,
    level_desc: ordinal(sp.level) + '-level',
    school: SCHOOLS[sp.school],
    class: ritual ? classes.concat(['Ritual Caster']) : classes,
    class_desc: classes.join(', '),
    subclasses: [],
    ritual: ritual,
    concentration: sp.duration.some(d => d.concentration),
    casting_time: formatTime(sp.time),
    range: formatRange(sp.range),
    duration: formatDuration(sp.duration),
    component_desc: ['v', 's', 'm', 'r'].filter(k => c[k]).map(k => k.toUpperCase()).join(', '),
    material_desc: typeof m === 'string' ? m : m && m.text ? m.text : '',
    material_cost: !!(m && (m.cost || m.consume)),
    desc: renderEntries(sp.entries),
    higher_level: (sp.entriesHigherLevel || []).map(e => renderEntries(e.entries || [e])).join(''),
  };
}

function getJSON(url) {
  return fetch(url).then(function(resp) {
    if (!resp.ok) throw new Error(`${url}: ${resp.status}`);
    return resp.json();
  });
}

function loadSpells(edition) {
  var config = EDITIONS[edition || '2024'];

  return Promise.all([
    getJSON('spell-ids.json'),
    getJSON('data/spells/sources.json'),
    getJSON('data/spells/index.json').then(index =>
      Promise.all(Object.values(index).map(f => getJSON('data/spells/' + f)))),
    Promise.all(CLASSES.map(c => getJSON(`data/class/class-${c.toLowerCase()}.json`))),
  ]).then(function([ids, sources, spellFiles, classFiles]) {
    var idsByKey = {},
        byId = [],
        byKey = {},
        raw = [];

    ids.forEach((k, i) => idsByKey[k.toLowerCase()] = i);

    spellFiles.forEach(f => f.spell.forEach(function(sp) {
      var key = spellKey(sp.name, sp.source),
          id = idsByKey[key];

      if (id === undefined) {
        console.warn('no ID for spell, run update-data.py:', key);
        return;
      }

      byId[id] = byKey[key] = normalizeSpell(sp, id, sources);
      raw.push(sp);
    }));

    raw = raw.filter(sp => config.excludeSources.indexOf(sp.source) === -1);

    var included = new Set(raw.map(sp => spellKey(sp.name, sp.source))),
        reprints = new Set(),
        reprinted = new Set();

    raw.forEach(function(sp) {
      (sp.reprintedAs || []).forEach(function(r) {
        if (!included.has(r.toLowerCase())) return;
        reprints.add(r.toLowerCase());
        reprinted.add(spellKey(sp.name, sp.source));
      });
    });

    var drop = config.preferReprints ? reprinted : reprints,
        spells = raw.map(sp => spellKey(sp.name, sp.source)).filter(k => !drop.has(k)).map(k => byKey[k]),
        inEdition = new Set(spells),
        byName = {};

    spells.sort((a, b) => a.name < b.name ? -1 : 1);
    spells.forEach(sp => byName[sp.name.toLowerCase()] = sp);

    var resolve = function(ref) {
      var [name, source] = ref.split('#')[0].split('|'),
          sp = source ? byKey[spellKey(name, source)] : byName[name.toLowerCase()];
      return inEdition.has(sp) ? sp : undefined;
    };

    var subclasses = [];
    classFiles.forEach(f => (f.subclass || []).forEach(function(sc) {
      if (config.classSources.indexOf(sc.classSource) === -1 || config.excludeSources.indexOf(sc.source) !== -1) return;

      var lists = {};
      (sc.additionalSpells || []).forEach(function(a) {
        var name = a.name ? `${sc.shortName} (${a.name})` : sc.shortName,
            list = lists[name] = lists[name] || [];

        ['prepared', 'known', 'expanded'].forEach(type => Object.values(a[type] || {}).forEach(function(v) {
          (Array.isArray(v) ? v : v._ || []).forEach(function(ref) {
            var sp = typeof ref === 'string' && resolve(ref);
            if (sp && list.indexOf(sp) === -1) list.push(sp);
          });
        }));
      });

      Object.keys(lists).forEach(function(name) {
        if (lists[name].length < 2) return;

        var key = `${sc.className}: ${name}`;
        subclasses.push({className: sc.className, name: name, key: key, spells: lists[name]});
        lists[name].forEach(sp => sp.subclasses.push(key));
      });
    }));

    subclasses.sort((a, b) => a.key < b.key ? -1 : 1);

    var counts = {};
    spells.forEach(sp => counts[sp.source] = (counts[sp.source] || 0) + 1);

    return {
      spells: spells,
      byId: byId,
      subclasses: subclasses,
      sources: Object.keys(counts).sort((a, b) => counts[b] - counts[a]),
    };
  });
}
