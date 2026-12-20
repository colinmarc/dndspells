var searchSpellTemplate = `
<tr class="spell searchspell">
  <td class="levelcol">{{level}}</td>
  <td class="namecol">{{name}}</td>
  <td class="classcol">{{class_desc}}</td>
  <td class="schoolcol">{{school}}</td>
  <td class="ritualcol">{{#ritual}}yes{{/ritual}}{{^ritual}}no{{/ritual}}</td>
  <td class="concentrationcol">{{#concentration}}yes{{/concentration}}{{^concentration}}no{{/concentration}}</td>
  <td class="componentcol">{{component_desc}}{{#material_cost}}*{{/material_cost}}</td>
  <td class="sourcecol">{{source}}</td>
</tr>
`;

var floatingDescriptionTemplate = `
<h2>{{name}}</h2>
<b>Casting Time:</b> {{casting_time}}<br/>
<b>Range:</b> {{range}}<br/>
<b>Components:</b> {{component_desc}}{{#material_cost}} ({{material_desc}}){{/material_cost}}<br/>
<b>Duration:</b> {{duration}}<br/>
{{{desc}}}
{{#higher_level}}
<p><b>At higher levels:</b></p>
{{{higher_level}}}
{{/higher_level}}
`;

Mustache.parse(searchSpellTemplate);
Mustache.parse(floatingDescriptionTemplate);

function intersects(sp, filter) {
  if (sp === undefined) sp = [];

  for (var v of sp) {
    if (filter.has(v)) return true;
  }

  return false;
}

$(document).ready(function() {
  var query = window.location.search.substring(1).split('&'),
      edition = query[0] === '' || query.indexOf('2024') !== -1 ? '2024' : '2014';

  loadSpells(edition).then(function(data) {
  var spells = data.spells,
      $selectedTable = $('#selectedtable'),
      $selectedTableBody = $('#selectedtablebody'),
      $searchTable = $('#searchtable'),
      $searchTableBody = $('#searchtablebody'),
      $moreRows = $('#morerows'),

      selectedSpells = new Set(),
      selectedSpellsBitSet = new BitSet(),

      // These filters are OR filters with eachother, but AND filters otherwise
      filterClasses = new Set(),
      filterSubclasses = new Set(),

      filterSources = new Set(),
      filterLevels = new Set(),
      filterSchools = new Set(),
      filterSearch = '';

  var filterSpell = function(sp) {
    if (selectedSpells.has(sp.id))
      return false;

    if (filterSearch !== "" && sp.name.toLowerCase().indexOf(filterSearch) === -1)
      return false;

    if (filterSources.size !== 0 && !filterSources.has(sp.source))
      return false;

    if ((filterClasses.size + filterSubclasses.size) !== 0 &&
       !(intersects(sp.class, filterClasses) ||
         intersects(sp.subclasses, filterSubclasses))) return false;

    if (filterSchools.size !== 0 && !filterSchools.has(sp.school))
      return false;

    if (filterLevels.size !== 0 && !filterLevels.has(sp.level))
      return false;

    return true;
  };

  var refilter = function() {
    var numSelected = 0;

    for (var row of $searchTableBody.children().toArray()) {
      var $row = $(row),
          sp = $row.data('sp');

      if (filterSpell(sp)) {
        if (numSelected < 100)
          $row.show();
        else
          $row.hide();

        numSelected++;
      } else {
        $row.hide();
      }
    }

    if (numSelected > 100) {
      var remaining = numSelected - 100;
      $moreRows.html(`${remaining} more...`);
      $moreRows.show();
    } else {
      $moreRows.hide();
    }

    // Make the selected table's widths match.
    $selectedTableBody.find('td').each(function (i) {
      $(this).width($($("#searchtablebody tr:first td")[i%6]).width());
    })
  };

  // Initial render.
  spells.forEach(function(sp, i) {
    var $row = $(Mustache.render(searchSpellTemplate, sp));
    $row.data('sp', sp);

    if (i >= 100) {
      $row.hide();
    }

    $searchTableBody.append($row);
  });

  $searchTable.stupidtable();
  $('#startsorted').stupidsort();

  $searchTable.on('aftertablesort', function() { refilter(); });
  refilter();

  // Hovering description.
  var $floater = $('#floater');
  $(document).on('mousemove', function(e){
    var x = e.pageX + 5,
        y = e.pageY + 5,
        floaterHeight = $floater.height(),
        documentHeight = $(document).height();

    if (y + floaterHeight > $(document).height() && floaterHeight < documentHeight)
      y = e.pageY - 15 - $floater.height();

    $floater.css({
      position: 'absolute',
      left:  x,
      top:   y
    });
  });

  $(document).on('mouseenter', '.spell', function() {
    var sp = $(this).data('sp');

    var $content = $(Mustache.render(floatingDescriptionTemplate, sp));
    $floater.html($content);
    $floater.show();
  });

  $(document).on('mouseleave', '.spell', function() {
    $floater.hide();
  });

  // Selecting spells.
  var $selectInstructions = $('#selectinstructions'),
      $generate = $('#generate');

  var selectSpell = function(sp) {
    var $row = $(Mustache.render(searchSpellTemplate, sp));
    $row.data('sp', sp)
    $selectedTableBody.append($row);

    selectedSpells.add(sp.id);
    selectedSpellsBitSet.set(sp.id, 1);

    $selectInstructions.hide();
  }

  var sortSelected = function() {
    $selectedTableBody.children().sort(function(row1, row2) {
      var sp1 = $(row1).data('sp'),
          sp2 = $(row2).data('sp')

      if (sp1.level == sp2.level)
        return sp1.name < sp2.name ? -1 : 1;
      else
        return sp1.level < sp2.level ? -1 : 1;
    }).appendTo($selectedTableBody);
  }

  var updateSelected = function() {
    var ref = selectedSpellsBitSet.toString(16) + (edition === '2024' ? '&2024' : '');

    $generate.attr('href', 'gen.html?' + ref)
    history.replaceState(history.state, document.title, window.location.pathname + '?' + ref);
  }

  $searchTableBody.find('.spell').bind('click', function() {
    selectSpell($(this).data('sp'));
    sortSelected();
    updateSelected();
    refilter();
  });

  // Load from querystring.
  if (query[0] !== "") {
    new BitSet('0x' + query[0]).toArray().map(id => data.byId[id]).filter(Boolean).forEach(selectSpell);

    sortSelected();
    updateSelected();
    refilter();
  }

  // Deselecting spells.
  $selectedTableBody.on('click', '.spell', function() {
    var $this = $(this),
        sp = $this.data('sp');

    $(this).remove();
    selectedSpells.delete(sp.id);
    refilter();

    selectedSpellsBitSet.set(sp.id, 0);
    updateSelected();

    if (selectedSpells.size === 0)
      $selectInstructions.show();
  });

  var emptySpells = function() {
    $selectedTableBody.empty();
    selectedSpells = new Set();
    selectedSpellsBitSet = new BitSet();
    updateSelected();
    refilter();

    $selectInstructions.show();
  }

  $('#emptyspellbook').bind('click', emptySpells);

  // Preset spellbooks.
  var $presetSelect = $('#presetselect'),
      $presetMaxLevelSelect = $('#presetmaxlevel'),
      $presetSourceSelect = $('#presetsource'),
      presets = new Map();

  var loadPreset = function() {
    var preset = $presetSelect.val(),
        maxLevel = parseInt($presetMaxLevelSelect.val()),
        source = $presetSourceSelect.val();

    if (!presets.has(preset)) return;

    emptySpells();

    console.time('preset');

    presets.get(preset).map(id => data.byId[id]).filter(function(sp) {
      if (source === 'phb' && sp.source !== 'PHB' && sp.source !== 'XPHB')
        return false;

      return sp.level <= maxLevel;
    }).forEach(selectSpell);

    sortSelected();
    updateSelected();
    refilter();

    console.timeEnd('preset');
  }

  $presetSelect.bind('change', loadPreset);
  $presetMaxLevelSelect.bind('change', loadPreset);
  $presetSourceSelect.bind('change', loadPreset);

  // Generate presets.
  var addPreset = function(name, desc, ids) {
    presets.set(name, ids);
    $(`<option value="${name}">${desc}</option>`).appendTo($presetSelect);
  }

  CLASSES.forEach(function(c) {
    var base = spells.filter(sp => sp.class.indexOf(c) !== -1);
    if (base.length === 0) return;

    addPreset(c, `${c} Base`, base.map(sp => sp.id));
    data.subclasses.filter(sc => sc.className === c).forEach(sc =>
      addPreset(sc.key, sc.key, base.concat(sc.spells.filter(sp => base.indexOf(sp) === -1)).map(sp => sp.id)));
  });

  $('#edition').val(edition).bind('change', function() {
    window.location.search = selectedSpellsBitSet.toString(16) + ($(this).val() === '2024' ? '&2024' : '');
  });

  // Filter buttons.
  var toggleFilter = function(dom, filter, v) {
    var $this = $(dom);

    if ($this.hasClass('selected')) {
      $this.removeClass('selected');
      filter.delete(v);
    } else {
      $this.addClass('selected');
      filter.add(v);
    }

    refilter();
  }

  var addFilterButton = function($container, cls, filter, value, label) {
    $(`<a class="filterbutton ${cls}"></a>`).text(label || value).appendTo($container)
      .bind('click', function() { toggleFilter(this, filter, value) });
    $container.append(' ');
  };

  data.sources.forEach(s => addFilterButton($('#sourcefilters'), 'filtersource', filterSources, s));
  CLASSES.concat(['Ritual Caster']).forEach(c => addFilterButton($('#classfilters'), 'filterclass', filterClasses, c));
  CLASSES.forEach(function(c) {
    var subclasses = data.subclasses.filter(sc => sc.className === c);
    if (subclasses.length === 0) return;

    var $row = $(`<div>${c}: </div>`).appendTo('#subclassfilters');
    subclasses.forEach(sc => addFilterButton($row, 'filtersubclass', filterSubclasses, sc.key, sc.name));
  });

  $('#clearsources').bind('click', function() {
    $('a.filtersource').removeClass('selected');
    filterSources.clear();
    refilter();
  });

  $('#clearlists').bind('click', function() {
    $('a.filterclass, a.filtersubclass').removeClass('selected');
    filterClasses.clear();
    filterSubclasses.clear();
    refilter();
  });

  $('#filternecromancy').bind('click', function() { toggleFilter(this, filterSchools, 'Necromancy') });
  $('#filterabjuration').bind('click', function() { toggleFilter(this, filterSchools, 'Abjuration') });
  $('#filterconjuration').bind('click', function() { toggleFilter(this, filterSchools, 'Conjuration') });
  $('#filterevocation').bind('click', function() { toggleFilter(this, filterSchools, 'Evocation') });
  $('#filtertransmutation').bind('click', function() { toggleFilter(this, filterSchools, 'Transmutation') });
  $('#filterenchantment').bind('click', function() { toggleFilter(this, filterSchools, 'Enchantment') });
  $('#filterdivination').bind('click', function() { toggleFilter(this, filterSchools, 'Divination') });
  $('#filterillusion').bind('click', function() { toggleFilter(this, filterSchools, 'Illusion') });
  $('#clearschools').bind('click', function() {
    $('a.filterschool').removeClass('selected');
    filterSchools = new Set();
    refilter();
  });

  $('#filterlevel0').bind('click', function() { toggleFilter(this, filterLevels, 0) });
  $('#filterlevel1').bind('click', function() { toggleFilter(this, filterLevels, 1) });
  $('#filterlevel2').bind('click', function() { toggleFilter(this, filterLevels, 2) });
  $('#filterlevel3').bind('click', function() { toggleFilter(this, filterLevels, 3) });
  $('#filterlevel4').bind('click', function() { toggleFilter(this, filterLevels, 4) });
  $('#filterlevel5').bind('click', function() { toggleFilter(this, filterLevels, 5) });
  $('#filterlevel6').bind('click', function() { toggleFilter(this, filterLevels, 6) });
  $('#filterlevel7').bind('click', function() { toggleFilter(this, filterLevels, 7) });
  $('#filterlevel8').bind('click', function() { toggleFilter(this, filterLevels, 8) });
  $('#filterlevel9').bind('click', function() { toggleFilter(this, filterLevels, 9) });
  $('#clearlevels').bind('click', function() {
    $('a.filterlevel').removeClass('selected');
    filterLevels = new Set();
    refilter();
  });

  var $searchBox = $('#searchinput');
  $searchBox.bind('input', function() {
    filterSearch = $(this).val();
    refilter();
  });

  $('#clearsearch').bind('click', function() {
    $searchBox.val('');
    filterSearch = '';
    refilter();
  });

  $('#clearfilters').bind('click', function() {
    $('.filterbutton').removeClass('selected');

    filterSources.clear();
    filterClasses.clear();
    filterSubclasses.clear();
    filterSchools = new Set();
    filterLevels = new Set();

    $searchBox.val('');
    filterSearch = '';

    refilter();
  });
  });
});
