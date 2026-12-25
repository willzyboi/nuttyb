'use strict';
(() => {
  const WILLBOIZY_LOBBY_SETTINGS={"mode":"Raptors","map":"Full Metal Plate (12P)","start":"No Rush","wave":"mini","raptorHP":2,"queenHP":2,"values":{"teamsize":12,"assistdronesbuildpowermultiplier":1,"commanderbuildersbuildpower":1000,"commanderbuildersrange":1000,"disablemapdamage":1,"experimentalextraunits":1,"experimentallegionfaction":1,"maxunits":10000,"multiplier_energyconversion":1,"multiplier_energyproduction":1,"multiplier_losrange":1,"multiplier_maxvelocity":1,"multiplier_metalextraction":1,"multiplier_radarrange":1,"multiplier_turnrate":1,"multiplier_weapondamage":1,"multiplier_weaponrange":1,"raptor_spawntimemult":1,"releasecandidates":1,"startenergy":10000,"startenergystorage":10000,"startmetal":10000,"startmetalstorage":10000,"scavunitsforplayers":1,"forceallunits":1,"unit_restrictions_noair":0,"unit_restrictions_noendgamelrpc":0,"unit_restrictions_noextractors":1,"unit_restrictions_nolrpc":0,"unit_restrictions_notacnukes":0,"evocom":0,"unit_restrictions_nonukes":1,"multiplier_resourceincome":2,"multiplier_shieldpower":2,"multiplier_builddistance":2,"multiplier_buildpower":2,"raptor_queen_count":100,"raptor_spawncountmult":3,"raptor_firstwavesboost":4,"raptor_graceperiodmult":3,"raptor_queentimemult":1.3,"startpostype":2,"tweakunits4":0,"tweakunits5":0,"tweakunits6":0,"tweakunits7":0,"tweakunits8":0,"tweakunits9":0,"tweakdefs9":0}};
  const byId = new Map(COMMUNITY_TWEAKS.map(t => [t.id, t]));
  const state = () => config.community ||= {profile:'will', difficulty:'custom', extras:{}, library:[], lobbyTag:''};
  function applyDifficultyPackage(value){
    const c=state();
    if(!['normal','custom','easy','medium'].includes(value))value='normal';
    if(value==='normal'){
      const original=WILLBOIZY_LOBBY_SETTINGS;config.raptorHP=original.raptorHP;config.queenHP=original.queenHP;
      for(const key of ['raptor_queen_count','raptor_spawncountmult','raptor_firstwavesboost'])config.values[key]=original.values[key];
    }else if(value!=='custom'){
      config.raptorHP=config.queenHP={easy:1.3,medium:1.5}[value];
      config.values.raptor_queen_count=12;config.values.raptor_spawncountmult=2;config.values.raptor_firstwavesboost=3;
    }
    c.difficulty=value;
  }
  if(!state().balancePackagesVersion){
    state().balancePackagesVersion=1;
    applyDifficultyPackage('normal');
  }
  function normalizeDifficulty(){
    const c=state();
    c.extras ||= {};
    for (const key of ['geo','effectsMode','lightEffects','reducedDeaths']) delete c.extras[key];
    delete c.launcherLimit;
    delete c.lobbyTag;
    if(c.difficulty==='hard')applyDifficultyPackage('normal');
    delete c.hardSettings;
  }
  normalizeDifficulty();
  const source = (id) => byId.get(id).source.replaceAll('$HP_MULTIPLIER$', String(id === 'queen-hp-template' ? config.queenHP || 1 : config.raptorHP || 1));
  const EFFECTS_LUA = (level) => "do\n local level="+level+"\n local custom={steel_dome=true,epic_starfall=true,epic_calamity=true,epic_ragnarok=true,armannit4=true,cordoomt4=true,legbastiont4=true,epic_bastion=true}\n for name,unit in pairs(UnitDefs) do\n  local raptor=name:find('raptor',1,true)~=nil\n  if custom[name] or (level>=2 and raptor) or level>=3 then\n   for _,weapon in pairs(unit.weapondefs or {}) do\n    if level>=2 or weapon.cegtag=='arty-heavy-purple' then weapon.cegtag='' end\n    weapon.smoketrail=false weapon.smoketrailcastshadow=false weapon.camerashake=0\n    if level>=2 then\n     local kind=string.lower(type(weapon.weapontype)=='string' and weapon.weapontype or '')\n     if kind~='shield' then\n      weapon.explosiongenerator=custom[name] and (level==3 and 'custom:laserhit-mini-purple' or 'custom:laserhit-small-purple') or 'custom:laserhit-mini'\n     end\n    end\n   end\n   if level>=3 then unit.leavetracks=false if unit.customparams then unit.customparams.usebuildinggrounddecal=false end end\n  end\n end\nend";
  const originalGenerate = generate;
  const originalGame = gameCommands;
  const priorities = ['raptor-hp-template','queen-hp-template','main-defs','eco-t3','builders-t3','defences-t3','defences-t4','mini-bosses','mini-bosses-extended','wave-challenge','cross-faction-t2','lrpc-rebalance','eco-t4','rflrpc-t4','air-rework-t4','unit-launchers','geo+walls-t3','mega-nuke'];
  const compactLuaCache = new Map();
  function compactLua(code) {
    if (compactLuaCache.has(code)) return compactLuaCache.get(code);
    const tokens=(code.match(/--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|\[(=*)\[[\s\S]*?\]\2\]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_][\w]*|0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\.\.\.|\.\.|==|~=|<=|>=|\S/g)||[]).filter(t=>!t.startsWith('--'));
    let out='',previous='';
    for(const token of tokens){const gap=previous && ((/[\w]$/.test(previous)&&/^[\w]/.test(token))||(previous==='-'&&token==='-')||(previous==='['&&token.startsWith('['))||(previous.endsWith(']')&&token===']')||(/\d$/.test(previous)&&token.startsWith('.'))||(previous.endsWith('.')&&(/^[\d.]/.test(token))));out+=(gap?' ':'')+token;previous=token;}
    if (compactLuaCache.size >= 500) compactLuaCache.clear();
    compactLuaCache.set(code, out);
    return out;
  }
  function halfRateEpicDefinitions(code) {
    const ast=window.luaparse.parse(code,{luaVersion:'5.1',ranges:true}),edits=[];
    const fields=(table)=>table?.type==='TableConstructorExpression'?table.fields:[];
    function visit(node){
      if(!node||typeof node!=='object')return;
      if(node.type==='AssignmentStatement'&&node.variables.some(v=>v.type==='MemberExpression'&&['epic_calamity','epic_ragnarok'].includes(v.identifier?.name))){
        const factor=node.variables.some(v=>v.type==='MemberExpression'&&v.identifier?.name==='epic_calamity')?4:2;
        const tables=node.init.flatMap(v=>v.type==='CallExpression'?v.arguments:[v]);
        for(const table of tables)for(const field of fields(table))if(field.key?.name==='weapondefs')for(const weapon of fields(field.value))for(const stat of fields(weapon.value)){
          const key=stat.key?.name;
          if(['reloadtime','energypershot','metalpershot'].includes(key)&&stat.value.type==='NumericLiteral')edits.push([stat.value.range,stat.value.value*factor]);
          if(key==='damage')for(const armour of fields(stat.value))if(armour.value.type==='NumericLiteral')edits.push([armour.value.range,armour.value.value*factor]);
        }
      }
      for(const [key,value]of Object.entries(node))if(key!=='range'){if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);}
    }
    visit(ast);
    for(const [range,value]of edits.sort((a,b)=>b[0][0]-a[0][0]))code=code.slice(0,range[0])+value+code.slice(range[1]);
    return code;
  }
  function packForBar(lines) {
    const result=lines.filter(c=>!/^!bset tweak(?:defs|units)\d* /i.test(c));
    const slots=lines.map(c=>c.match(/^!bset (tweak(defs|units)(\d*)) (\S+)$/i)).filter(m=>m&&m[4]!=='0').sort((a,b)=>(a[2]==='units'?0:1)-(b[2]==='units'?0:1)||Number(a[3]||0)-Number(b[3]||0));
    const unitSources=[],definitionSources=[];
    // RAPTOR BROOD SQUAD PROFILE (test page only).
    // BAR's raptor_spawn_defs.lua reads these UnitDef customParams when building
    // squadSpawnOptionsTable. This adds weighted squads without a new gadget/download.
    // The work is one-time UnitDef setup; it adds no per-frame processing.
    definitionSources.push(compactLua(`do
 local defs=UnitDefs or {}
 local squads={
  -- Earlier phase: modest brood groups.
  raptor_land_swarmer_brood_t2_v1={count=3,min=45,max=150,weight=1,rarity='special'},
  raptor_allterrain_arty_brood_t2_v1={count=1,min=75,max=190,weight=1,rarity='special'},
  -- Mid phase: fewer, tougher brood units.
  raptor_land_swarmer_brood_t3_v1={count=2,min=120,max=280,weight=2,rarity='special'},
  -- Late phase: single high-tier units, weighted more heavily.
  raptor_land_swarmer_brood_t4_v1={count=1,min=220,max=999,weight=4,rarity='special'},
  raptor_allterrain_arty_brood_t4_v1={count=1,min=240,max=999,weight=2,rarity='special'},
  raptor_air_bomber_brood_t4_v2={count=1,min=260,max=999,weight=2,rarity='special'},
  raptor_air_bomber_brood_t4_v3={count=1,min=300,max=999,weight=2,rarity='special'},
  raptor_air_bomber_brood_t4_v4={count=1,min=340,max=999,weight=2,rarity='special'},
 }
 for name,p in pairs(squads) do
  local u=defs[name]
  if u then
   u.customparams=u.customparams or {}
   local cp=u.customparams
   cp.raptorcustomsquad='1'
   cp.raptorsquadunitsamount=p.count
   cp.raptorsquadminanger=p.min
   cp.raptorsquadmaxanger=p.max
   cp.raptorsquadweight=p.weight
   cp.raptorsquadrarity=p.rarity
  end
 end
end`));
    for(const m of slots){const code=compactLua(decodeLua(m[4]));
      if(m[2]==='units'){
        try{window.luaparse.parse('return '+code,{luaVersion:'5.1'});unitSources.push(code);}
        catch{window.luaparse.parse(code,{luaVersion:'5.1'});definitionSources.push(code);}
      }else definitionSources.push(code);
    }
    const performanceLevel = Math.max(0, Math.min(3, Number(state().extras.performanceLevel ?? 2) || 0));
    definitionSources.push(compactLua(EFFECTS_LUA(performanceLevel)));
    definitionSources.push(compactLua("-- QUEEN_PHASE_STABILITY_START\ndo\n local defs=UnitDefs or {}\n local disabled={armmlv=true,steel_dome=true,legstarfall_scav=true,legministarfall_scav=true,legstarfall=true,legministarfall=true,armvulc=true,corbuzz=true,armminivulc=true,corminibuzz=true,armvulc_scav=true,corbuzz_scav=true,armminivulc_scav=true,corminibuzz_scav=true}\n for name in pairs(disabled) do if defs[name] then defs[name].maxthisunit=0 end end\n for _,u in pairs(defs) do\n  if u.buildoptions then for i=#u.buildoptions,1,-1 do if disabled[u.buildoptions[i]] then table.remove(u.buildoptions,i) end end end\n end\n local u=defs.epic_elysium\n if u then\n  u.maxthisunit=nil\n  u.customparams=u.customparams or {}\n  u.customparams.i18n_en_tooltip='Shield with faint visuals.'\n end\n for _,unit in pairs(defs) do\n  for _,weapon in pairs(unit.weapondefs or {}) do\n   if string.lower(type(weapon.weapontype)=='string' and weapon.weapontype or '')=='shield' and weapon.shield then\n    weapon.shield.alpha=0.03\n    weapon.shield.visiblerepulse=false\n   end\n  end\n end\n -- Keep the engine fallback name consistent with the translated custom name.\n local names={armannit4='Legendary Pulsar',cordoomt4='Legendary Bulwark',legbastiont4='Legendary Bastion',epic_elysium='Epic Elysium',epic_calamity='Epic Calamity',epic_ragnarok='Epic Ragnarok'}\n for name,unit in pairs(defs) do\n  local cp=unit.customparams or {}\n  local label=names[name] or cp.i18n_en_humanname or unit.name\n  if type(label)=='string' and label~='' then\n   unit.name=label\n   unit.customparams=cp\n   cp.i18n_en_humanname=label\n   cp.i18nfromunit=nil\n   cp.i18n_en_tooltip=cp.i18n_en_tooltip or unit.description or unit.tooltip or label\n   unit.description=cp.i18n_en_tooltip\n  end\n end\nend\n-- QUEEN_PHASE_STABILITY_END\n"));
    // Gantries produce constructors and support builders only, including taxed variants.
    definitionSources.push(compactLua("do local defs=UnitDefs or {} for name,factory in pairs(defs) do local gantry=name:find('shltx',1,true) or name:find('gant',1,true) or name:find('apt3',1,true) if gantry and factory.buildoptions then for i=#factory.buildoptions,1,-1 do local unit=defs[factory.buildoptions[i]] local support=unit and (unit.builder==true or (tonumber(unit.workertime) or 0)>0 or unit.canresurrect==true) if not support then table.remove(factory.buildoptions,i) end end end end end"));
    definitionSources.push(compactLua(`do\n local defs=UnitDefs or {}\n local explosions={}\n local function copy(t)local n={} for k,v in pairs(t)do n[k]=type(v)=='table' and copy(v) or v end return n end\n if VFS and VFS.DirList and VFS.Include then\n  local ok,system=pcall(VFS.Include,'gamedata/system.lua')\n  if ok and type(system)=='table' then\n   local shared={}\n   for _,path in ipairs(VFS.DirList('weapons/','*.lua',nil,true))do\n    local env={Shared=shared,BAR=BAR,GetFilename=function()return path end} env._G=env setmetatable(env,{__index=system})\n    local loaded,items=pcall(VFS.Include,path,env,VFS_MODES)\n    if loaded and type(items)=='table' then for name,w in pairs(items)do if type(name)=='string' and type(w)=='table' then explosions[string.lower(name)]=w end end end\n   end\n  end\n end\n for unitName,u in pairs(defs)do\n  u.sfxtypes=u.sfxtypes or {}\n  for _,key in ipairs({'pieceexplosiongenerators','crashexplosiongenerators'})do local list=u.sfxtypes[key] or {} for i in pairs(list)do list[i]='blank' end if not next(list) then list[1]='blank' end u.sfxtypes[key]=list end\n  u.weapondefs=u.weapondefs or {}\n  for _,key in ipairs({'explodeas','selfdestructas'})do\n   local name=u[key]\n   local baseName=unitName:gsub('_scav$','') local prefix=baseName:sub(1,3) local suffix=baseName:sub(4) local fusion=(prefix=='arm' or prefix=='cor' or prefix=='leg') and (suffix=='afust3_200' or suffix=='afust4')\n   if not fusion and type(name)=='string' and name~='' then\n    local base=u.weapondefs[string.lower(name)] or explosions[string.lower(name)]\n    if base then
local silent=copy(base)
silent.explosiongenerator='custom:blank' silent.cegtag='' silent.camerashake=0
local cp=u.customparams or {}
local commander=cp.iscommander or unitName:match('^armcom') or unitName:match('^corcom') or unitName:match('^legcom')
if commander then silent.avoidfeature=true end
local alias='wmod_quiet_'..key
u.weapondefs[alias]=silent u[key]=alias
end\n   end\n  end\n end\nend`));
    definitionSources.push(compactLua(`do
 local defs=UnitDefs or {}
 for name,u in pairs(defs) do
  local cp=u.customparams or {}
  local commander=cp.iscommander or name:match('^armcom') or name:match('^corcom') or name:match('^legcom')
  if commander then
   local dead=u.featuredefs and u.featuredefs.dead
   if dead then dead.resurrectable=1 end
  end
 end
end`));
    definitionSources.push(compactLua("-- BEAM_HOLO_PROTECTION_START\n-- Run after clones and repairs so inherited weapons are protected too.\ndo\n local defs=UnitDefs or {}\n local families={armanni=true,armannit3=true,armannit4=true,cordoom=true,cordoomt3=true,cordoomt4=true,legbastion=true,legbastiont4=true,epic_bastion=true,epic_ragnarok=true}\n for name,unit in pairs(defs) do\n  local base=name:gsub('_scav$','')\n  if families[base] then\n   for _,weapon in pairs(unit.weapondefs or {}) do\n    local kind=string.lower(type(weapon.weapontype)=='string' and weapon.weapontype or '')\n    if kind=='beamlaser' or kind=='lasercannon' or kind=='lightningcannon' then\n     weapon.collidefriendly=false\n     weapon.avoidfriendly=false\n     weapon.collideneutral=false\n     weapon.avoidneutral=false\n     -- Collision flags alone do not suppress splash at the beam endpoint.\n     weapon.impactonly=true\n    end\n   end\n  end\n end\nend\n-- BEAM_HOLO_PROTECTION_END\n"));
    definitionSources.push(compactLua("-- COMMANDER_DRONE_CONSTRUCTION_TURRETS\ndo\n local defs=UnitDefs or {}\n for _,faction in ipairs({'arm','cor','leg'}) do\n  local turret=faction..'nanotc'\n  if defs[turret] then\n   for _,suffix in ipairs({'assistdrone','assistdrone_land'}) do\n    local drone=defs[faction..suffix]\n    if drone then\n     drone.buildoptions=drone.buildoptions or {}\n     local found=false\n     for _,option in pairs(drone.buildoptions) do if option==turret then found=true break end end\n     if not found then drone.buildoptions[#drone.buildoptions+1]=turret end\n    end\n   end\n  end\n end\nend"));
    const unitChunks=[];
    for(const code of unitSources){
      if(slotCommand('tweakunits9',code).length<=14480){unitChunks.push(code);continue;}
      const ast=window.luaparse.parse('return '+code,{luaVersion:'5.1',ranges:true}),expression=ast.body[0]?.arguments[0];
      if(expression?.type!=='TableConstructorExpression')throw Error('A custom unit expression is too large for one BAR slot. Reduce it in the Workshop.');
      let fields=[];
      for(const field of expression.fields){const part=code.slice(field.range[0]-7,field.range[1]-7);const next='{'+[...fields,part].join(',')+'}';if(fields.length&&slotCommand('tweakunits9',next).length>14480){unitChunks.push('{'+fields.join(',')+'}');fields=[];}fields.push(part);if(slotCommand('tweakunits9','{'+part+'}').length>14480)throw Error('One unit definition is too large for a BAR slot. Reduce it in the Workshop.');}
      if(fields.length)unitChunks.push('{'+fields.join(',')+'}');
    }
    definitionSources.push(compactLua("do\n local u=(UnitDefs or {}).epic_starfall\n local weapons=u and u.weapondefs or {}\n local w=weapons.epic_purple_cataclysm\n local barrage=weapons.epic_rocket_barrage\n if barrage then barrage.energypershot=88750 end\n if w then\n  local oldDamage=tonumber((w.damage or {}).default) or 1\n  local scale=320000/oldDamage\n  for armor,damage in pairs(w.damage or {}) do w.damage[armor]=damage*scale end\n  w.energypershot=420000\n  w.name='Starfall Rift Orb'\n  w.weaponvelocity=4500 w.hightrajectory=0 u.hightrajectory=0\n  w.impactonly=true w.noselfdamage=true\n  w.collidefriendly=false w.avoidfriendly=false\n  w.cratermult=0 w.craterboost=0 w.impulsefactor=0\n  w.burst=1 w.projectiles=1 w.burstrate=0 w.reloadtime=10\n  w.windup=0 w.weapontimer=10\n  w.size=32 w.sizedecay=0 w.accuracy=0 w.sprayangle=0\n  w.rgbcolor='0.65 0.12 1' w.rgbcolor2='0.95 0.65 1'\n  w.cegtag='arty-heavy-purple'\n  w.explosiongenerator='custom:starfire-explosion'\n  w.camerashake=0\n  u.customparams=u.customparams or {}\n  u.customparams.i18n_en_tooltip='Rift Orb siege cannon. One massive purple shot every 10 seconds; 320,000 damage per shot; 3,000 range.'\n end\nend"));
    const definitionChunks=[];let current='';
    for(const originalCode of definitionSources){
      const code=halfRateEpicDefinitions(originalCode);
      const ast=window.luaparse.parse(code,{luaVersion:'5.1',ranges:true});
      // Preserve each original slot's scope. Most slots are already isolated do/end blocks.
      const scoped=ast.body.every(n=>n.type==='DoStatement')?ast.body.map(n=>code.slice(...n.range)):['do '+code+' end'];
      for(const block of scoped){const next=current?current+' '+block:block;if(current&&slotCommand('tweakdefs9',next).length>16000){definitionChunks.push(current);current='';}if(slotCommand('tweakdefs9',block).length>16000)throw Error('One Lua block exceeds BAR’s 16,000-character slot limit. Reduce it in the Workshop.');current=current?current+' '+block:block;}
    }
    if(current)definitionChunks.push(current);
    // Keep final names and restrictions outside the optional code's failure scope.
    const tail=definitionChunks.pop();
    const tailAst=window.luaparse.parse(tail,{luaVersion:'5.1',ranges:true});
    const cut=tailAst.body.find(n=>tail.slice(...n.range).includes('wmod_blocked_combat')||tail.slice(...n.range).includes("epic_elysium='Epic Elysium'"))?.range[0];
    if(cut>0){const prefix=tail.slice(0,cut),final=tail.slice(cut);definitionChunks.push("do local ok,e=pcall(function() "+prefix+" end)if not ok then Spring.Echo('NuttyB tweak failed',e)end end "+final);}
    else definitionChunks.push(tail);
    // Final independent slot: custom display names must survive optional tweak failures.
    definitionChunks.push(compactLua("do\n local pluto=(UnitDefs or {}).legflak\n local slot=pluto and pluto.weapons and pluto.weapons[1]\n local name=slot and slot.def and string.lower(slot.def)\n local gun=name and pluto.weapondefs and pluto.weapondefs[name]\n if gun then\n  -- Align reload to simulation frames before calculating sustained AA damage.\n  local reload=math.max(1,math.floor((tonumber(gun.reloadtime) or 1)*30+0.5))/30\n  local rounds=math.max(1,tonumber(gun.burst) or 1)*math.max(1,tonumber(gun.projectiles) or 1)\n  gun.reloadtime=reload\n  gun.damage=gun.damage or {}\n  gun.damage.vtol=4000*reload/rounds\n end\nend\n"+"do\n local calamity=(UnitDefs or {}).epic_calamity\n if calamity then calamity.firestate=2 end\n local names={epic_calamity={'Epic Calamity','Heavy long-range plasma artillery.'},epic_ragnarok={'Epic Ragnarok','Experimental long-range beam artillery.'},epic_elysium={'Epic Elysium','Experimental area shield.'},cordoomt4={'Legendary Bulwark','Heavy defensive tower with scatter, heat-ray and point-defence weapons.'},armannit4={'Legendary Pulsar','Heavy tachyon defence tower.'},legbastiont4={'Legendary Bastion','Anti-swarm purple heat ray: 320-area blasts every 0.1 seconds. 100,000 HP; 75% less damage when fully closed/off.'}}\n local factions={arm='Armada',cor='Cortex',leg='Legion'}\n for prefix,faction in pairs(factions)do\n  names[prefix..'afust3_200']={'Legendary Fusion Reactor','Produces energy. Extremely explosive when destroyed.'}\n  names[prefix..'mmkrt3_200']={'Legendary Energy Converter','Converts energy into metal.'}\n  names[prefix..'uwadvmst3']={'T3 Hardened Metal Storage','Hardened tier 3 metal storage.'}\n  names[prefix..'uwadvest3']={'T3 Hardened Energy Storage','Hardened tier 3 energy storage.'}\n  names[prefix..'nanotct3']={'T3 Construction Turret','Tier 3 construction and repair support.'}\n end\n names.legadveconvt3_200=names.legmmkrt3_200\n names.legamstort3=names.leguwadvmst3\n names.legadvestoret3=names.leguwadvest3\n names.armadvestoret3=names.armuwadvest3\n names.coradvestoret3=names.coruwadvest3\n for key,u in pairs(UnitDefs or {})do\n  local cp=u.customparams or {} local entry=names[key]\n  local label=cp.i18n_en_humanname or (entry and entry[1]) or u.name\n  if type(label)=='string' and label~='' and label~=key and not label:match('^units%.') then\n   local description=cp.i18n_en_tooltip or (entry and entry[2]) or u.description or label\n   if type(description)~='string' or description=='' or description:match('^units%.') then description=entry and entry[2] or label end\n   u.name=label u.description=description u.customparams=cp cp.i18nfromunit=nil\n   for _,language in ipairs({'en','cs','de','es','fr','hr','it','lt','ru','zh','pl','pt','pt_br','tr','uk','ko','ja','nl','hu','en_us','en_gb'})do\n    cp['i18n_'..language..'_humanname']=label cp['i18n_'..language..'_tooltip']=description\n   end\n  end\n end\nend".replaceAll('100,000 HP; 75% less damage when fully closed/off.','Original purple heatray defensive tower.')));
    definitionChunks.push(compactLua("-- COMBAT_POPULATION_RULES_START\ndo\n local defs=UnitDefs or {}\n for name,u in pairs(defs) do\n  local mobile=(tonumber(u.speed or u.maxvelocity) or 0)>0 or u.canfly==true\n  local support=u.builder==true and u.buildoptions and next(u.buildoptions)\n  local satellite=name:match('^armsat') or name:match('^corsat') or name:match('^legsat')\n  if mobile and not support and not satellite and not ((tonumber(u.transportcapacity) or 0)>0) then\n   u.customparams=u.customparams or {}\n   u.customparams.wmod_blocked_combat=true\n   if name:match('^arm') or name:match('^cor') or name:match('^leg') then u.maxthisunit=0 end\n  end\n end\n for name,u in pairs(defs) do\n  if (name=='armbotrail' or name:match('^armbotrail_')) and name~='armbotrail' then\n   u.maxthisunit=0\n   u.customparams=u.customparams or {}\n   u.customparams.wmod_blocked_combat=true\n  end\n end\n for _,u in pairs(defs) do\n  if u.buildoptions then\n   for i=#u.buildoptions,1,-1 do\n    local option=defs[u.buildoptions[i]]\n    if option and option.customparams and option.customparams.wmod_blocked_combat then table.remove(u.buildoptions,i) end\n   end\n  end\n end\n -- Launcher ammunition must remain spawnable; combat menus stay filtered above.\n if defs.corjugg then defs.corjugg.maxthisunit=nil end\nif defs.armbotrail then\n  local t3={armt3aide=true,armt3airaide=true,cort3aide=true,cort3airaide=true,legt3aide=true,legt3airaide=true}\n  for name,u in pairs(defs) do\n   local faction=name:match('^arm') or name:match('^leg') or name:match('^cor')\n   local mobile=(tonumber(u.speed or u.maxvelocity) or 0)>0 or u.canfly==true\n   if t3[name] or (faction and mobile and u.builder==true and u.buildoptions and next(u.buildoptions)) then\n    u.buildoptions=u.buildoptions or {}\n    local found=false\n    for _,option in pairs(u.buildoptions) do if option=='armbotrail' then found=true break end end\n    if not found then u.buildoptions[#u.buildoptions+1]='armbotrail' end\n   end\n  end\n end\nend\n-- COMBAT_POPULATION_RULES_END\n\ndo\n for _,name in ipairs({'epic_calamity','epic_ragnarok','epic_starfall'}) do\n  local u=(UnitDefs or {})[name]\n  if u then\n   u.customparams=u.customparams or {} u.customparams.maxrange=2500\n   for _,w in pairs(u.weapondefs or {}) do\n    if string.lower(type(w.weapontype)=='string' and w.weapontype or '')~='shield' then w.range=2500 end\n   end\n  end\n end\nend\n"));
    {
      definitionChunks.push(compactLua(`do
 local incomeByLevel={{100,50},{1500,250},{24000,1100},{360000,5280}}
 for level,income in ipairs(incomeByLevel) do
  local name=level==1 and 'armcom' or 'armcomlvl'..level
  local commander=UnitDefs[name]
  if commander then
   commander.energymake=income[1]
   commander.metalmake=income[2]
  end
 end
end`));
      definitionChunks.push(compactLua("do\n local defs=UnitDefs or {}\n local u=defs.armbotrail\n if u then\n  local reference=defs.epic_calamity\n  if reference then\n   u.collisionvolumescales=reference.collisionvolumescales\n   u.collisionvolumeoffsets=reference.collisionvolumeoffsets\n   u.collisionvolumetype=reference.collisionvolumetype\n  end\n  local ragnarok=defs.epic_ragnarok or {}\n  u.metalcost=tonumber(ragnarok.metalcost) or 180000\n  u.energycost=tonumber(ragnarok.energycost) or 2600000\n  local health=tonumber(u.health or u.maxdamage)\n  if health then u.health=math.floor(health*1.5+0.5) end\n  u.name='Cataclysm Siege Launcher'\n  u.firestate=0\n  u.customparams=u.customparams or {}\n  local tip='Cataclysm siege launcher: fires a huge purple shell for 1,500,000 direct-hit damage, followed by a purple Juno pulse. 3,200 range; one shot every 30 seconds; costs 10,000 metal per shot. Direct hits only; no allied damage.'\n  u.description=tip\n  u.customparams.i18nfromunit=nil\n  u.customparams.maxrange=3200\n  for _,lang in ipairs({'en','cs','de','es','fr','hr','it','lt','ru','zh','pl','pt','pt_br','tr','uk','ko','ja','nl','hu','en_us','en_gb'}) do\n   u.customparams['i18n_'..lang..'_humanname']=u.name\n   u.customparams['i18n_'..lang..'_tooltip']=tip\n  end\n  u.maxthisunit=nil\n  for key,w in pairs(u.weapondefs or {}) do\n   if w.customparams and w.customparams.spawns_name then\n    u.weapondefs[key]={name='Purple Cataclysm Shell',weapontype='Cannon',turret=true,range=3200,reloadtime=30,burst=1,projectiles=1,stockpile=false,metalpershot=10000,energypershot=(tonumber(w.energypershot) or 0)*3,weaponvelocity=1250,mygravity=0.22,gravityaffected=true,heightboostfactor=8,hightrajectory=0,accuracy=1,sprayangle=0,size=120,stages=16,separation=0.5,rgbcolor='0.65 0.05 1',rgbcolor2='1 0.3 1',cegtag='arty-heavy-purple',areaofeffect=600,edgeeffectiveness=0.25,explosiongenerator='custom:juno-explo-purple',soundhit='junohit2',soundhitwet='splshbig',soundstart='lrpcshot3',impulsefactor=0,craterareaofeffect=600,craterboost=0,cratermult=0,impactonly=true,noselfdamage=true,avoidfriendly=false,collidefriendly=false,avoidfeature=false,collidefeature=false,waterbounce=false,numbounce=0,damage={default=1500000},customparams={}}\n   end\n  end\n end\n local ragnarok=defs.epic_ragnarok\n if ragnarok then\n  local weapon=(ragnarok.weapondefs or {}).apocalypse_plasma_cannon\n  local slot=(ragnarok.weapons or {})[1]\n  if weapon and slot then\n   weapon.name='Ragnarok Heavy Anti-Air Beam'\n   weapon.weapontype='BeamLaser'\n   weapon.range=2500\n   weapon.reloadtime=6\n   weapon.beamtime=0.2\n   weapon.rgbcolor='0.05 1 1'\n   weapon.rgbcolor2='0.65 1 1'\n   weapon.explosiongenerator='custom:laserhit-small-blue'\n   weapon.areaofeffect=0\n   weapon.impactonly=true\n   weapon.noselfdamage=true\n   weapon.collidefriendly=false\n   weapon.avoidfriendly=false\n   weapon.cratermult=0\n   weapon.craterboost=0\n   weapon.burst=1\n   weapon.projectiles=1\n   weapon.damage={default=30000,vtol=90000}\n   slot.onlytargetcategory='SURFACE VTOL'\n   slot.badtargetcategory='NOTAIR'\n   local tip='Long-range anti-air beam. Prioritises aircraft and can engage ground targets. 2,500 range.'\n   ragnarok.description=tip\n   ragnarok.customparams=ragnarok.customparams or {}\n   ragnarok.customparams.i18nfromunit=nil\n   for _,lang in ipairs({'en','cs','de','es','fr','hr','it','lt','ru','zh','pl','pt','pt_br','tr','uk','ko','ja','nl','hu','en_us','en_gb'}) do\n    ragnarok.customparams['i18n_'..lang..'_tooltip']=tip\n   end\n  end\n end\nend"));
      definitionChunks.push(compactLua("do\n local defs=UnitDefs\n local factions={'arm','cor','leg'}\n local menus={}\n for level=1,10 do\n  local suffix=level==1 and '' or 'lvl'..level\n  local options={}\n  for _,faction in ipairs(factions) do\n   local commander=defs[faction..'com'..suffix]\n   if commander then\n    for _,field in ipairs({'speed','maxvelocity'}) do\n     if tonumber(commander[field]) then commander[field]=tonumber(commander[field])*1.15 end\n    end\n    commander.customparams=commander.customparams or {}\n    commander.customparams.blackouts_commander=faction\n    commander.customparams.blackouts_level=level\n    for _,name in pairs(commander.buildoptions or {}) do\n     local unit=defs[name]\n     if unit and not unit.canfly and (tonumber(unit.speed or unit.maxvelocity) or 0)==0 and\n        not (unit.customparams or {}).wmod_blocked_combat then options[name]=true end\n    end\n   end\n  end\n  local list={}\n  for name in pairs(options) do list[#list+1]=name end\n  table.sort(list)\n  menus[level]=list\n end\n for level,list in ipairs(menus) do\n  local commander=defs[level==1 and 'legcom' or 'legcomlvl'..level]\n  if commander then\n   local options,seen={},{}\n   local slots={}\n   for slot in pairs(commander.buildoptions or {}) do\n    if type(slot)=='number' then slots[#slots+1]=slot end\n   end\n   table.sort(slots)\n   for _,slot in ipairs(slots) do\n    local name=commander.buildoptions[slot]\n    if not seen[name] then options[#options+1]=name seen[name]=true end\n   end\n   for _,name in ipairs(list) do\n    if name:match('^leg') and not seen[name] then options[#options+1]=name end\n   end\n   commander.buildoptions=options\n  end\n end\nend"));
      definitionChunks.push(compactLua(`do
 local walls={
  armdrag=true,armfdrag=true,armfort=true,armlwall=true,armfirewall=true,armannit4=true,
  cordrag=true,corfdrag=true,corfort=true,cormwall=true,cortyrant=true,
  legdrag=true,legfdrag=true,legfort=true,legforti=true,legrwall=true,
 }
 -- The hardened T3 construction turrets receive their commander's XP,
 -- but do not return XP to the commander.
 for _,name in ipairs({'armnanotct3','cornanotct3','legnanotct3'}) do
  local turret=UnitDefs[name]
  if turret then
   turret.customparams=turret.customparams or {}
   turret.customparams.blackouts_commander_xp_turret=1
  end
 end
 for name in pairs(walls) do
  local wall=UnitDefs[name]
  if wall then
   wall.customparams=wall.customparams or {}
   wall.customparams.blackouts_wall=1
  end
 end
 for _,faction in ipairs({'arm','leg'}) do
  for level=1,10 do
   local name=faction..'com'..(level==1 and '' or 'lvl'..level)
   local commander=UnitDefs[name]
   if commander then
    commander.customparams=commander.customparams or {}
    local params=commander.customparams
    local parents=params.parentsinheritxp or ''
    local children=params.childreninheritxp or ''
    local function addType(value,kind)
     if value:find(kind,1,true) then return value end
     return (value..' '..kind):gsub('^%s+','')
    end
    -- All commanders receive XP from mobile units they build and pass XP to them.
    parents=addType(parents,'MOBILEBUILT')
    children=addType(children,'MOBILEBUILT')
    if faction=='leg' then
     params.blackouts_return_turret_xp=nil
     params.blackouts_grant_turret_xp=nil
     parents=addType(parents,'TURRET')
     children=addType(children,'TURRET')
     params.inheritxpratemultiplier=params.inheritxpratemultiplier or 0.5
    elseif faction=='arm' then
     -- Armada weapon turrets use the dedicated gadget; marked walls stay excluded.
     if parents:find('TURRET',1,true) then params.blackouts_return_turret_xp=1 end
     if children:find('TURRET',1,true) then params.blackouts_grant_turret_xp=1 end
     parents=parents:gsub('TURRET','')
     children=children:gsub('TURRET','')
    end
    params.parentsinheritxp=parents
    params.childreninheritxp=children
   end
  end
 end
end`));
    }
    definitionChunks.push(compactLua(`do
 local sanctuary=UnitDefs.corgatet3
 local bulwark=UnitDefs.cordoomt4
 local repulsor=sanctuary and (sanctuary.weapondefs or {}).repulsor
 if bulwark and repulsor and repulsor.shield then
  local weapon={}
  for key,value in pairs(repulsor) do weapon[key]=value end
  local shield={}
  for key,value in pairs(repulsor.shield) do shield[key]=value end
  weapon.shield=shield
  weapon.range=800
  shield.radius=800
  shield.power=25000
  shield.startingpower=25000
  shield.powerregen=250
  shield.powerregenenergy=1100
  shield.alpha=0.0015
  shield.visiblerepulse=false
  bulwark.weapondefs.bulwark_shield=weapon
  bulwark.weapons[#bulwark.weapons+1]={def='BULWARK_SHIELD',onlytargetcategory='NOTSUB'}
  local params=bulwark.customparams
  params.shield_radius=shield.radius
  params.shield_power=shield.power
  params.shield_color_mult=0.05
 end
 if sanctuary then
  sanctuary.maxthisunit=nil
  sanctuary.explodeas=''
  sanctuary.selfdestructas=''
 end
end`));
    definitionChunks.push(compactLua(`do
 local defs=UnitDefs
 local chassis=defs.cordoomt4 or defs.cordoomt3
 if chassis then
  local function copy(value)
   if type(value)~='table' then return value end
   local result={}
   for key,item in pairs(value) do result[key]=copy(item) end
   return result
  end
  local function weapon(unit)
   local slot=unit and unit.weapons and unit.weapons[1]
   return slot and unit.weapondefs and unit.weapondefs[slot.def:lower()],slot
  end
  local function replace(id,name,description,main,groundSlot,airUnit)
   local antiAir,airSlot=weapon(airUnit)
   if not defs[id] or not main or (airUnit and not antiAir) then return end
   local tower=copy(chassis)
   tower.name=name
   tower.description=description
   tower.buildpic=defs[id].buildpic
   tower.icontype=defs[id].icontype
   tower.weapondefs={ground_weapon=copy(main)}
   tower.weapons={copy(groundSlot)}
   tower.weapons[1].def='GROUND_WEAPON'
   tower.weapons[1].onlytargetcategory='SURFACE'
   if antiAir then
    tower.weapondefs.anti_air=copy(antiAir)
    tower.weapons[2]=copy(airSlot)
    tower.weapons[2].def='ANTI_AIR'
    tower.weapons[2].onlytargetcategory='VTOL'
   end
   tower.nochasecategory=''
   local params=tower.customparams or {}
   tower.customparams=params
   params.i18nfromunit=nil
   params.shield_radius=nil
   params.shield_power=nil
   params.maxrange=math.max(tonumber(main.range) or 0,tonumber(antiAir and antiAir.range) or 0)
   for key in pairs(params) do
    if key:match('^i18n_.+_humanname$') then params[key]=name end
    if key:match('^i18n_.+_tooltip$') then params[key]=description end
   end
   params.i18n_en_humanname=name
   params.i18n_en_tooltip=description
   defs[id]=tower
   return tower
  end
  local lightning,bastionSlot=weapon(defs.epic_bastion)
  if not lightning then
   lightning={areaofeffect=8,avoidfeature=false,beamttl=1,burst=10,burstrate=0.03333,craterareaofeffect=0,craterboost=0,cratermult=0,duration=1,edgeeffectiveness=0.15,explosiongenerator="custom:genericshellexplosion-medium-lightning2",firestarter=50,impactonly=1,impulsefactor=0,intensity=24,name="Midas Torrent",noselfdamage=true,range=1000,reloadtime=1,rgbcolor="1.0 0.9 0.1",soundhit="lashit",soundhitwet="sizzle",soundstart="lghthvy1",soundtrigger=true,thickness=2,turret=true,weapontype="LightningCannon",weaponvelocity=450,customparams={spark_ceg="genericshellexplosion-splash-lightning",spark_forkdamage="0.33",spark_maxunits="5",spark_range="60",},damage={default=446,vtol=43,},}
   lightning.collidefriendly=false
   lightning.avoidfriendly=false
   bastionSlot={fastautoretargeting=true}
  end
  local bastion=replace('legbastiont4','Legendary Bastion','Midas Torrent lightning and rapid heavy Pluto anti-air flak (64,000 base DPS against aircraft).',lightning,bastionSlot,defs.legflak)
  if bastion then
   -- Do not let allied towers block aiming or intercept either weapon.
   for _,gun in pairs(bastion.weapondefs) do
    gun.avoidfriendly=false
    gun.collidefriendly=false
   end
   local flak=bastion.weapondefs.anti_air
   local reload=math.max(1,math.floor((tonumber(flak.reloadtime) or 1)*15+0.5))/30
   local rounds=math.max(1,tonumber(flak.burst) or 1)*math.max(1,tonumber(flak.projectiles) or 1)
   flak.reloadtime=reload
   flak.damage.vtol=64000*reload/rounds
  end
  local original=defs.armannit4 and copy(defs.armannit4)
  if original then
   original.name='Legendary Pulsar'
   original.description='Rapid-fire tachyon defence'
   original.builder=false
   original.buildoptions={}
   original.onoffable=true
   original.activatewhenbuilt=true
   original.script='Units/ARMANNI.cob'
   original.customparams=original.customparams or {}
   original.customparams.i18nfromunit=nil
   for key in pairs(original.customparams) do
    if key:match('^i18n_.+_humanname$') then original.customparams[key]=original.name end
    if key:match('^i18n_.+_tooltip$') then original.customparams[key]=original.description end
   end
   original.customparams.i18n_en_humanname=original.name
   original.customparams.i18n_en_tooltip=original.description
   defs.wmod_legendary_pulsar=original
   for _,u in pairs(defs) do
    if u.buildoptions then
     local found,wall=false,false
     for _,id in pairs(u.buildoptions) do
      if id=='wmod_legendary_pulsar' then found=true end
      if id=='armannit4' then wall=true end
     end
     if wall and not found then u.buildoptions[#u.buildoptions+1]='wmod_legendary_pulsar' end
    end
   end
  end
  local tachyon,pulsarSlot=weapon(defs.armannit4)
  local pulsar=replace('armannit4','Hardened Construction Wall Turret','Construction wall; T3 assist, range 100',tachyon,pulsarSlot)
  if pulsar then
   local nano=defs.armnanotct3 or {}
   pulsar.activatewhenbuilt=true
   pulsar.onoffable=true
   pulsar.canattack=false
   pulsar.weapons={}
   pulsar.weapondefs={}
   pulsar.customparams.maxrange=nil
   pulsar.builder=true
   pulsar.yardmap=''
   pulsar.buildoptions={}
   pulsar.canmove=false
   pulsar.canassist=true
   pulsar.canrepair=true
   pulsar.canguard=true
   pulsar.canfight=true
   pulsar.canpatrol=true
   pulsar.canstop=true
   pulsar.workertime=nano.workertime or 1900
   pulsar.builddistance=100
  end
 end
end`));
    definitionChunks.push(compactLua(`do
 local colours={
  legbastiont4={'0.15 1 0.25','0.65 1 0.65','green'},
  armannit4={'0.2 0.55 1','0.65 0.85 1','blue'},
  cordoomt4={'1 0.15 0.12','1 0.6 0.55','red'},
 }
 for name,colour in pairs(colours) do
  local tower=UnitDefs[name]
  if tower then
   for _,gun in pairs(tower.weapondefs or {}) do
    if gun.shield then
     gun.shield.goodcolor={1,0.15,0.12,gun.shield.alpha}
     gun.shield.badcolor={0.6,0.05,0.03,gun.shield.alpha}
    else
     local impact='laserhit-small-'..colour[3]
     gun.rgbcolor=colour[1]
     gun.rgbcolor2=colour[2]
     gun.explosiongenerator='custom:'..impact
     if gun.customparams and gun.customparams.spark_ceg then gun.customparams.spark_ceg=impact end
    end
   end
  end
 end
end`));
    definitionChunks.push(compactLua(`do
 local guns,walls={},{}
 for name,unit in pairs(UnitDefs) do
  local params=unit.customparams or {}
  local playerUnit=name:match('^arm') or name:match('^cor') or name:match('^leg') or name:match('^epic_')
  local available=playerUnit and not name:find('_scav',1,true) and
   not params.wmod_blocked_combat and tonumber(unit.maxthisunit)~=0
  if available then
   if params.blackouts_wall then
    walls[#walls+1]=name
   elseif not unit.canfly and (tonumber(unit.speed or unit.maxvelocity) or 0)==0 then
    for _,slot in pairs(unit.weapons or {}) do
     local gun=slot.def and (unit.weapondefs or {})[slot.def:lower()]
     if gun and (gun.weapontype or ''):lower()~='shield' then
      guns[#guns+1]=name
      break
     end
    end
   end
  end
 end
 table.sort(guns)
 table.sort(walls)
 for _,faction in ipairs({'leg','cor'}) do
  local additions=faction=='leg' and {} or walls
  for level=1,10 do
   local commander=UnitDefs[faction..'com'..(level==1 and '' or 'lvl'..level)]
   if commander then
    local options=commander.buildoptions or {}
    local seen={}
    for _,name in pairs(options) do seen[name]=true end
    for _,name in ipairs(additions) do
     if not seen[name] then options[#options+1]=name seen[name]=true end
    end
    commander.buildoptions=options
   end
  end
 end
end`));
    definitionChunks.push(compactLua(`do
 local defs=UnitDefs
 local walls={cordoomt4=true,legbastiont4=true,armannit4=true}
 local guns={epic_ragnarok=true,epic_calamity=true,epic_starfall=true,armbotrail=true}
 local function available(name)
  local u=defs[name]
  return u and tonumber(u.maxthisunit)~=0 and not (u.customparams or {}).wmod_blocked_combat
 end
 local function tip(u,text)
  u.description=text
  local p=u.customparams or {} u.customparams=p p.i18nfromunit=nil
  for key in pairs(p) do if key:match('^i18n_.+_tooltip$') then p[key]=text end end
  p.i18n_en_tooltip=text
 end
 local function isgun(u)
  if u.canfly or (tonumber(u.speed or u.maxvelocity) or 0)~=0 then return false end
  for _,slot in pairs(u.weapons or {}) do
   local w=slot.def and (u.weapondefs or {})[slot.def:lower()]
   if w and (w.weapontype or ''):lower()~='shield' then return true end
  end
  return false
 end
 for _,faction in ipairs({'cor','leg'}) do
  for level=1,10 do
   local u=defs[faction..'com'..(level==1 and '' or 'lvl'..level)]
   if u then
    local options,seen={},{}
    local function add(name) if not seen[name] then options[#options+1]=name seen[name]=true end end
    for _,name in pairs(u.buildoptions or {}) do
     local target=defs[name]
     local wall=walls[name] or target and (target.customparams or {}).blackouts_wall
     if faction=='cor' then
      if not guns[name] and (not target or wall or not isgun(target)) then add(name) end
     elseif not wall and (guns[name] or not target or not isgun(target) or name:match('^leg')) then add(name) end
    end
    local additions=faction=='cor' and walls or guns
    local sorted={} for name in pairs(additions) do sorted[#sorted+1]=name end table.sort(sorted)
    for _,name in ipairs(sorted) do if available(name) then add(name) end end
    u.buildoptions=options
    tip(u,faction=='cor' and 'Wall builder; no gun structures' or 'Gun builder; no walls')
   end
  end
 end
 for level=1,10 do
  local u=defs['armcom'..(level==1 and '' or 'lvl'..level)]
  if u then tip(u,'Economy commander') end
 end
 if defs.cordoomt4 then tip(defs.cordoomt4,'Shield wall; shield off when closed') end
 if defs.legbastiont4 then tip(defs.legbastiont4,'Lightning defence with rapid Pluto anti-air flak (64,000 base aircraft DPS)') end
 local gunTips={epic_ragnarok='Long-range anti-air beam',epic_calamity='Heavy siege artillery',epic_starfall='Rift Orb siege cannon',armbotrail='Cataclysm siege launcher; 10,000 metal per shot'}
 for name in pairs(guns) do
  local u=defs[name]
  if u then tip(u,gunTips[name]) end
 end
 if defs.epic_ragnarok then defs.epic_ragnarok.firestate=2 end
end`));
    // Keep defence captions within one short line; BAR adds live stats below.
    definitionChunks.push(compactLua(`do
 local captions={
  cordoomt4='Shield wall; shield off when closed',
  legbastiont4='Lightning defence with rapid Pluto anti-air flak',
  armannit4='Construction wall; T3 assist, range 100',
  wmod_legendary_pulsar='Rapid-fire tachyon defence',
  epic_bastion='Chain-lightning defence',
  epic_elysium='Area shield',
  corgatet3='Area shield; no death explosion',
  epic_ragnarok='Long-range anti-air beam',
  epic_calamity='Heavy siege artillery',
  epic_starfall='Rift Orb siege cannon',
  armbotrail='Cataclysm siege launcher; 10,000 metal per shot',
  legflak='Anti-air flak turret',
  steel_dome='Anti-air defence',
 }
 for name,u in pairs(UnitDefs) do
  local p=u.customparams or {}
  local caption=captions[name]
  local static=not u.canfly and (tonumber(u.speed or u.maxvelocity) or 0)==0
  local player=name:match('^arm') or name:match('^cor') or name:match('^leg') or name:match('^epic_') or name=='steel_dome'
  if not caption and static and player and next(u.weapons or {}) then
   local old=p.i18n_en_tooltip or u.description or u.tooltip or ''
   if type(old)=='string' and (#old>42 or old:find('[\\r\\n]')) then
    local shield,armed=false,false
    for _,w in pairs(u.weapondefs or {}) do
     if w.shield or (w.weapontype or ''):lower()=='shield' then shield=true else armed=true end
    end
    caption=shield and (armed and 'Armed shield defence' or 'Area shield') or 'Defensive weapon structure'
   end
  end
  if caption then
   u.customparams=p p.i18nfromunit=nil
   u.description=caption u.tooltip=caption
   for key in pairs(p) do if key:match('^i18n_.+_tooltip$') then p[key]=caption end end
   p.i18n_en_tooltip=caption
  end
 end
end`));
    // SCAV_COMMANDER_GANTRY: run after the final combat and support-menu filters.
    {const code=compactLua("-- Separate shared gantry, available to Armada, Cortex and Legion constructors.\ndo\n local defs=UnitDefs or {}\n local boss=defs.scavengerbossv4\n local base=defs.corgant_scav or defs.corgant\n if boss and base then\n  local function copy(t)\n   local result={}\n   for k,v in pairs(t) do result[k]=type(v)=='table' and copy(v) or v end\n   return result\n  end\n  local id='wmod_scav_commander_gantry'\n  local gantry=copy(base)\n  gantry.name='Scavenger Commander Gantry'\n  gantry.description='Builds the Epic Scavenger Commander.'\n  gantry.buildoptions={'scavengerbossv4'}\n  gantry.maxthisunit=nil\n  gantry.customparams=gantry.customparams or {}\n  gantry.customparams.wmod_blocked_combat=nil\n  gantry.customparams.i18nfromunit=nil\n  gantry.customparams.i18n_en_humanname=gantry.name\n  gantry.customparams.i18n_en_tooltip=gantry.description\n  defs[id]=gantry\n  boss.maxthisunit=nil\n  boss.customparams=boss.customparams or {}\n  boss.customparams.wmod_blocked_combat=nil\n  local t3={armt3aide=true,armt3airaide=true,cort3aide=true,cort3airaide=true,legt3aide=true,legt3airaide=true}\n  for name,u in pairs(defs) do\n   local faction=name:match('^arm') or name:match('^cor') or name:match('^leg')\n   local options=u.buildoptions\n   if faction and u.builder==true and options then\n    local eligible=t3[name]\n    local found=false\n    for _,option in pairs(options) do\n     if option==id then found=true end\n     if option:find('shltx',1,true) or option:find('gant',1,true) or option:find('apt3',1,true) then eligible=true end\n    end\n    if eligible and not found then options[#options+1]=id end\n   end\n  end\n end\nend\n");const last=definitionChunks.length-1;
      if(slotCommand('tweakdefs9',definitionChunks[last]+' '+code).length<=16000)definitionChunks[last]+=' '+code;else definitionChunks.push(code);
      const blocks=definitionChunks.flatMap(chunk=>{const ast=window.luaparse.parse(chunk,{luaVersion:'5.1',ranges:true});return ast.body.map(n=>chunk.slice(...n.range));});
      definitionChunks.length=0;let packed='';
      for(const block of blocks){if(packed&&slotCommand('tweakdefs9',packed+' '+block).length>16000){definitionChunks.push(packed);packed='';}packed+=(packed?' ':'')+block;}
      if(packed)definitionChunks.push(packed);
    }
    for(const [type,chunks] of [['tweakunits',unitChunks],['tweakdefs',definitionChunks]]){
      if(chunks.length>10)throw Error('This selection needs more than ten '+type+' slots. Remove an optional tweak.');
      for(let i=0;i<10;i++){const notice=type==='tweakunits'&&i===0&&chunks[i]?'--[=['+COMMUNITY_LICENSE+'\nSource: github.com/nuttyb-community/nuttyb; original author comments are retained in the website tweak browser.]=]\n':'';result.push(slotCommand(type+(i||''),chunks[i]?notice+chunks[i]:''));}
    }
    return result;
  }
  function appendSource(commands, type, code) {
    if (!code.trim()) return;
    const slots = Array.from({length:10}, (_,i) => type + (i || ''));
    const matchers = slots.map(slot => new RegExp('^!bset '+slot+' (\\S+)$','i'));
    const index = matchers.findIndex(re => !commands.some(c => {const m=c.match(re);return m && m[1] !== '0';}));
    if (index < 0 && type === 'tweakdefs') {
      const re = /^!bset tweakdefs8 (\S+)$/i;
      const at = commands.findIndex(c => re.test(c));
      const payload = commands[at].match(re)[1];
      const existing = payload === '0' ? '' : decodeLua(payload);
      commands[at] = slotCommand('tweakdefs8', 'do\n'+existing+'\nend\ndo\n'+code+'\nend');
      return;
    }
    if (index < 0) throw Error('All '+type+' slots are full. Remove a tweak or combine code in the editor.');
    const re = matchers[index];
    for(let i=commands.length-1;i>=0;i--) if(re.test(commands[i])) commands.splice(i,1);
    commands.push(slotCommand(slots[index],code));
  }
  gameCommands = function() {
    let lines = originalGame();
    lines = lines.map(c => c.startsWith('$rename ') ? '$rename WMod PVE NuttyB '+config.mode+(config.mode==='Raptors'?' [Qx'+config.values.raptor_queen_count+']['+(config.queenHP||1)+'xQHP]['+(config.raptorHP||1)+'xRHP]':' ['+(config.scavHP||1)+'xHP]['+(config.bossHP||1)+'xBHP]') : c);
    return lines;
  };
  function communityCommands() {
    const c = state(), defs=[], units=['main-units'];
    for(const [id,module] of [['ARMADA_COMMANDER','evocom-arm'],['CORTEX_COMMANDER','evocom-cor'],['LEGION_COMMANDER','evocom-leg']]) if(selected(id)) units.push(module);
    if(c.extras.rebalance) units.push('rflrpc-rebalance');
    defs.push('raptor-hp-template','queen-hp-template','main-defs');
    for(const [id,module] of [['T3_ECO','eco-t3'],['T3_BUILDERS','builders-t3'],['CROSS_FACTION','cross-faction-t2'],['LRPC','lrpc-rebalance'],['T4_ECO','eco-t4'],['T4_AIR','air-rework-t4'],['UNIT_LAUNCHERS','unit-launchers'],['MEGA_NUKE','mega-nuke']]) if(selected(id)) defs.push(module);
    defs.push('defences-t3');
    if(['LEGENDARY_BASTION','LEGENDARY_BULWARK','LEGENDARY_PULSAR'].some(selected)) defs.push('defences-t4');
    if(['RAGNAROK','CALAMITY','STARFALL'].some(selected)) defs.push('rflrpc-t4');
    const wave = {mini:'mini-bosses',extended:'mini-bosses-extended',experimental:'wave-challenge'}[config.wave];
    if(config.mode==='Raptors' && wave) defs.push(wave);
    const ordered = priorities.filter(id => defs.includes(id));
    const lines = gameCommands();
    // Keep ordered module boundaries intact; table expressions use their own unit slots.
    for(const id of units) appendSource(lines,'tweakunits',source(id));
    let chunk='';
    for(const id of ordered) {
      const block='do\n'+source(id)+'\nend\n';
      if(chunk && chunk.length+block.length>22000){appendSource(lines,'tweakdefs',chunk);chunk='';}
      chunk+=block;
    }
    // Keep per-unit selections effective even when a community module creates a group.
    const disabled = [['LEGENDARY_BASTION','legbastiont4'],['LEGENDARY_BULWARK','cordoomt4'],['LEGENDARY_PULSAR','armannit4'],['RAGNAROK','epic_ragnarok'],['CALAMITY','epic_calamity'],['STARFALL','epic_starfall']].filter(([id])=>!selected(id)).map(([,name])=>name);
    chunk += "\ndo local removed={"+disabled.map(name=>"['"+name+"']=true").join(',')+"} for name in pairs(removed) do UnitDefs[name]=nil end for _,u in pairs(UnitDefs) do if u.buildoptions then for i=#u.buildoptions,1,-1 do if removed[u.buildoptions[i]] then table.remove(u.buildoptions,i) end end end end local p=UnitDefs.armannit4 if p then p.damagemodifier=0.15 p.onoffable=true p.script='Units/ARMANNI.cob' p.customparams=p.customparams or {} p.customparams.i18n_en_tooltip='Rapid-fire tachyon bolts. Takes 85% less damage when fully closed/off.' end end\n";
    if(chunk)appendSource(lines,'tweakdefs',chunk);
    // Include the mod's anti-air option without replacing the community artillery.
    if(selected('STEEL_DOME'))appendSource(lines,'tweakdefs',STEEL_DOME_LUA);
    for(const type of ['tweakunits','tweakdefs']) for(let i=0;i<10;i++) {
      const slot=type+(i||'');if(!lines.some(l=>l.startsWith('!bset '+slot+' ')))lines.push('!bset '+slot+' 0');
    }
    return withCustomTweaks(lines);
  }
  generate = function() {
    normalizeDifficulty();
    const c=state();
    let commands=c.profile==='community'?communityCommands():originalGenerate().join('\n').split('\n');
    let extras='';
    if(c.profile==='will') {
      const wave={extended:'mini-bosses-extended',experimental:'wave-challenge'}[config.wave];
      if(config.mode==='Raptors' && wave)extras+='do\n'+source(wave)+'\nend\n';
      if(c.extras.rebalance)appendSource(commands,'tweakunits',source('rflrpc-rebalance'));
    }
    for(const id of c.library || []) if(byId.get(id)?.misc)extras+='do\n'+source(id)+'\nend\n';
    if(extras)appendSource(commands,'tweakdefs',extras);
    commands=packForBar(commands);
    for(const [slot,code] of Object.entries(config.slotEdits || {})) {
      if(!/^tweak(?:defs|units)[0-9]?$/.test(slot))continue;
      if(slotCommand(slot,code).length>16000)throw Error('The edited slot exceeds BAR’s 16,000-character limit.');
      const re=new RegExp('^!bset '+slot+' \\S+$','i');
      commands=commands.filter(c=>!re.test(c));commands.push(slotCommand(slot,code));
    }
    let room=commands.find(c=>c.startsWith('$rename '));
    commands=commands.filter(c=>!c.startsWith('$rename '));
    if(room)commands.push(room);
    const resetCommands=['tweakdefs','tweakunits'].flatMap(type=>Array.from({length:10},(_,i)=>'!bset '+type+(i||'')+' 0'));
    return [[...resetCommands,...cleanCommands(commands)].join('\n')];
  };
  const originalSave=save;
  save=function(){try{originalSave();document.getElementById('command-count').textContent=outputs[0].split('\n').length+' commands · '+new TextEncoder().encode(outputs[0]).length.toLocaleString()+' bytes';}catch(error){document.getElementById('status').textContent=error.message;}};
  const count=el('p','hint');count.id='command-count';document.getElementById('generated').before(count);
  const panel=el('section','panel consolidation-panel');panel.id='community-settings';
  panel.append(el('h2','','More ways to play'),el('p','hint','Choose a ruleset, then shape the battle.'));
  const controls=el('div','consolidation-controls');panel.append(controls);
  document.getElementById('configuration').prepend(panel);
  function field(label,options,value,change) {
    const wrap=el('label','consolidation-field'),text=el('span','',label),select=el('select');
    for(const [v,name] of options){const o=el('option','',name);o.value=v;select.append(o);}select.value=value;
    select.addEventListener('change',()=>{change(select.value);renderAll();renderExtras();});wrap.append(text,select);controls.append(wrap);return select;
  }
  function renderExtras() {
    normalizeDifficulty();
    controls.replaceChildren();const c=state();
    const quick=el('div','toolbar');quick.style.gridColumn='1 / -1';quick.style.flexWrap='wrap';
    const title=el('strong',"","Willboizy's Lobby Settings"),loadQuick=el('button',"",'Load preset'),copyQuick=el('button','primary','Copy lobby code');
    function loadWillboizy(){
      const prior=state(),chosenDifficulty=prior.difficulty||'normal',base=defaults(),p=WILLBOIZY_LOBBY_SETTINGS;
      config={...base,mode:p.mode,map:p.map,start:p.start,wave:p.wave,raptorHP:p.raptorHP,queenHP:p.queenHP};
      for(const [id,,min,max]of SLIDERS)if(Number.isFinite(p.values[id]))config.values[id]=Math.max(min,Math.min(max,p.values[id]));
      config.community={profile:'will',difficulty:chosenDifficulty,balancePackagesVersion:1,extras:{rebalance:false},library:[]};
      applyDifficultyPackage(chosenDifficulty);
      renderAll();renderExtras();if(typeof showCustomDraft==='function')showCustomDraft();
      document.getElementById('status').textContent="Willboizy's lobby settings loaded with the latest game code.";
    }
    loadQuick.addEventListener('click',loadWillboizy);
    copyQuick.addEventListener('click',async()=>{loadWillboizy();await copy(generate().join('\n'),copyQuick);});
    const copyHint=el('span','hint',"← This is Willboizy's lobby preset code — just paste it into your BAR lobby.");copyHint.style.margin='0';copyHint.style.flex='1 1 260px';copyQuick.setAttribute('aria-describedby','willboizy-copy-hint');copyHint.id='willboizy-copy-hint';
    const copyGuide=el('div','toolbar');copyGuide.style.flex='1 1 420px';copyGuide.style.minWidth='0';copyGuide.style.flexWrap='nowrap';copyQuick.style.flexShrink='0';copyGuide.append(copyQuick,copyHint);quick.append(title,loadQuick,copyGuide);controls.append(quick);

    field('Arsenal rules',[['will','Willboizy’s custom arsenal'],['community','Community NuttyB arsenal']],c.profile,v=>{c.profile=v;});
    field('Difficulty',[['normal','Normal'],['custom','My own settings'],['easy','Easy - 1.3x health'],['medium','Medium - 1.5x health']],c.difficulty||'normal',v=>{applyDifficultyPackage(v);});
    field('Performance effects', [['1','Light · custom T4 effects'],['2','Medium · T4 + Raptor weapon effects'],['3','Heavy · all-unit effects']], String(c.extras.performanceLevel ?? 2), v=>{c.extras.performanceLevel=Number(v);save();});
    controls.append(el('p','hint','The Starfall fix applies to every difficulty package.'));
    for(const [id,label] of [['rebalance','Rebalance standard Ragnarok, Calamity and Starfall']]){
      const l=el('label','tweak-row'),box=el('input');box.type='checkbox';box.checked=!!c.extras[id];box.addEventListener('change',()=>{c.extras[id]=box.checked;save();});l.append(box,el('span','',label));controls.append(l);
    }
    const more=el('details','setup-more-presets');
    more.append(el('summary','','Community presets'));
    const presets=el('div','toolbar');for(const [name,key] of [['Community default','default'],['Casual start','casual'],['Timuela · EvoEco','timuela']]){
      const b=el('button','',name);b.addEventListener('click',()=>applyPreset(key));presets.append(b);
    }more.append(presets);controls.append(more);
    const credit=el('p','hint');const a=el('a','','Community Lua credits & MIT licence');a.href='COMMUNITY-LUA-LICENSE.txt';a.target='_blank';credit.append(a);controls.append(credit);
  }
  async function applyPreset(key) {
    config=defaults();
    const c=state();c.profile='community';c.difficulty=key==='default'?'medium':'easy';c.extras={rebalance:true};config.raptorHP=config.queenHP=key==='default'?1.5:1.3;config.map='Full Metal Plate (12P)';config.start='No Rush';config.wave=key==='casual'?'none':'mini';config.values.multiplier_resourceincome=key==='casual'?2:1;config.values.multiplier_buildpower=key==='casual'?1.5:1;config.values.multiplier_builddistance=key==='default'?1.5:2;config.values.raptor_queen_count=key==='casual'?6:12;config.enabled={...defaults().enabled,T4_ECO:key!=='timuela'};
    if(key==='timuela') {
      try{
        const response=await fetch('https://raw.githubusercontent.com/timuela/BAR-widgets/refs/heads/main/tweaks/evo_eco-yardmaps.lua');if(!response.ok)throw Error('Download failed');const lua=await response.text();config.customTweaks=[...(config.customTweaks||[]),{slot:'tweakdefs9',source:lua}];
      }catch{document.getElementById('tools-status').textContent='Timuela settings loaded; EvoEco source could not be fetched. Use the creator link in the tweak browser to add it.';}
    }
    renderAll();renderExtras();showCustomDraft();
  }
  // Import/export settings and named presets without changing the existing save format.
  const saved=document.getElementById('saved-presets'),transfer=el('div','toolbar preset-transfer');
  const exportButton=el('button','','Export settings'),importLabel=el('label','file-control','Import settings'),importInput=el('input');importInput.type='file';importInput.accept='.json,application/json';importLabel.append(importInput);
  function download(name,text,type='text/plain'){const url=URL.createObjectURL(new Blob([text],{type})),a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  exportButton.addEventListener('click',()=>download('nutty-b-preset.json',JSON.stringify({version:1,name:'Nutty B config',configuration:config},null,2),'application/json'));
  importInput.addEventListener('change',async()=>{try{const data=JSON.parse(await importInput.files[0].text());const incoming=data.configuration||data;if(!incoming||typeof incoming!=='object'||Array.isArray(incoming))throw Error('Choose a configuration JSON file.');if('presetDifficulty' in incoming){applyCommunitySettings(incoming);return;}const base=defaults();config={...base,...incoming,values:{...base.values,...incoming.values},enabled:{...base.enabled,...incoming.enabled}};for(const [name,,min,max]of SLIDERS)config.values[name]=Math.min(max,Math.max(min,Number(config.values[name])||min));config.enabled.MAIN_DEFS=config.enabled.MAIN_UNITS=true;renderAll();renderExtras();showCustomDraft();document.getElementById('tools-status').textContent='Settings imported.';}catch(e){document.getElementById('tools-status').textContent=e.message;}finally{importInput.value='';}});
  function applyCommunitySettings(incoming){config=defaults();const c=state();c.profile='community';c.extras={rebalance:incoming.isRFLRPCRebalance!==false};const hp={Easy:1.3,Medium:1.5,Hard:3}[incoming.presetDifficulty]||1.5;config.raptorHP=config.queenHP=hp;config.map=REFERENCE_OPTIONS.presets.maps.some(m=>m.name===incoming.gameMap)?incoming.gameMap:config.map;config.start={'No rush':'No Rush','No rush solo':'No Rush Solo','Zero grace':'Zero Grace',Surrounded:'Surrounded'}[incoming.start]||config.start;config.wave={'None':'none','Mini Bosses':'mini','Mini Bosses Extended':'extended','Experimental Wave Challenge':'experimental'}[incoming.challenges]||'mini';for(const [prop,id]of [['incomeMult','multiplier_resourceincome'],['buildDistMult','multiplier_builddistance'],['buildPowerMult','multiplier_buildpower'],['queenCount','raptor_queen_count']])if(Number.isFinite(incoming[prop])){const spec=SLIDERS.find(s=>s[0]===id);config.values[id]=Math.max(spec[2],Math.min(spec[3],incoming[prop]));}config.enabled.T4_ECO=incoming.isEcoT4!==false;config.enabled.MEGA_NUKE=!!incoming.isMegaNuke;for(const id of ['RAGNAROK','CALAMITY','STARFALL'])config.enabled[id]=incoming.isRFLRPCT4!==false;renderAll();renderExtras();}
  transfer.append(exportButton,importLabel);saved.append(transfer);
  // One workspace brings together source browsing, Base64 and slot editing.
  const tools=el('section','panel');tools.id='tools';tools.hidden=true;
  tools.innerHTML='<h2>Tweak workshop</h2><p class="hint">Explore community Lua, convert code, save reusable tweaks, or edit generated slots.</p><div class="workshop-tabs"><button data-workshop="browse" class="primary">Tweak browser</button><button data-workshop="convert">Lua / Base64</button><button data-workshop="editor">Slot editor</button><button data-workshop="saved">Saved tweaks</button></div><div id="workshop-content"></div><p class="status" id="tools-status" role="status" aria-live="polite"></p>';
  document.getElementById('outputs').before(tools);
  const tab=el('button','','Workshop');tab.id='tools-tab';tab.setAttribute('aria-pressed','false');document.querySelector('.topnav').append(tab);
  const allTabs=['configuration','custom','widgets','library','tools','planner'];
  for(const name of allTabs)document.getElementById(name+'-tab').addEventListener('click',()=>{
    for(const id of allTabs){const on=id===name;const button=document.getElementById(id+'-tab');button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on));document.getElementById(id).hidden=!on;}
    document.getElementById('outputs').hidden=name!=='configuration';
    saved.hidden=name==='tools'||name==='widgets'||name==='library'||name==='planner';
  });
  const area=document.getElementById('workshop-content'),message=document.getElementById('tools-status');
  let mode='browse',draft='',draftType='tweakdefs',tweaks=[];
  try{tweaks=JSON.parse(localStorage.getItem('nutty-reusable-tweaks-v1')||'[]');if(!Array.isArray(tweaks))tweaks=[];}catch{}
  function textBox(value,label){const t=el('textarea','workshop-code');t.value=value;t.spellcheck=false;t.setAttribute('aria-label',label);return t;}
  function minifyLua(code) {
    validateLua(code);
    const tokens=code.match(/--\[(=*)\[[\s\S]*?\]\1\]|--[^\n]*|\[(=*)\[[\s\S]*?\]\2\]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[A-Za-z_][\w]*|0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|\.\.\.|\.\.|==|~=|<=|>=|\S/g)||[];
    const result=compactLua(code);
    validateLua(result);
    return result;
  }
  function validateLua(code) {
    try{return window.luaparse.parse(code,{luaVersion:'5.1',locations:true});}
    catch(error){try{return window.luaparse.parse('return '+code,{luaVersion:'5.1',locations:true});}catch{throw error;}}
  }
  function formatLua(code) {
    const ast=validateLua(code),lines=code.split('\n'),depth=lines.map(()=>0),protectedLines=new Set();
    for(const m of code.matchAll(/--\[(=*)\[[\s\S]*?\]\1\]|\[(=*)\[[\s\S]*?\]\2\]|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g)){
      const start=code.slice(0,m.index).split('\n').length-1;
      for(let i=1;i<m[0].split('\n').length;i++)protectedLines.add(start+i);
    }
    function visit(node){if(!node||typeof node!=='object')return;if(node.body&&node.loc)for(let i=node.loc.start.line;i<node.loc.end.line-1;i++)depth[i]++;for(const [key,value]of Object.entries(node))if(key!=='loc'){if(Array.isArray(value))value.forEach(visit);else if(value&&typeof value==='object')visit(value);}}
    // The root chunk is not a nested scope.
    ast.body.forEach(visit);
    const result=lines.map((line,i)=>protectedLines.has(i)?line:'  '.repeat(depth[i])+line.trim()).join('\n');
    validateLua(result);return result;
  }
  function renderWorkshop(){
    area.replaceChildren();tools.querySelectorAll('[data-workshop]').forEach(b=>b.classList.toggle('primary',b.dataset.workshop===mode));
    if(mode==='browse') {
      const search=el('input');search.type='search';search.placeholder='Find a tweak or author';search.setAttribute('aria-label','Search community tweaks');const list=el('div','library-grid');area.append(search,list);
      function draw(){list.replaceChildren();for(const t of COMMUNITY_TWEAKS.filter(t=>(t.title+' '+t.author+' '+t.path).toLowerCase().includes(search.value.toLowerCase()))){
        const card=el('article','library-card');card.append(el('h3','',t.title),el('small','','By '+t.author),el('p','hint',t.type+' · '+(t.misc?'Optional experiment':'Community foundation')));const actions=el('div','toolbar'),view=el('button','','View Lua');view.addEventListener('click',()=>{draft=source(t.id);draftType=t.type;mode='convert';renderWorkshop();});const link=el('a','','Creator source ↗');link.href=t.url;link.target='_blank';link.rel='noopener noreferrer';actions.append(view,link);
        if(t.misc){const label=el('label'),check=el('input');check.type='checkbox';check.checked=(state().library||[]).includes(t.id);check.addEventListener('change',()=>{const ids=new Set(state().library||[]);check.checked?ids.add(t.id):ids.delete(t.id);state().library=[...ids];save();});label.append(check,el('span','','Include in battle'));actions.append(label);}
        card.append(actions);list.append(card);
      }}search.addEventListener('input',draw);draw();
      const link=el('a','widget-link','Timuela EvoEco source ↗');link.href='https://github.com/timuela/BAR-widgets/blob/main/tweaks/evo_eco-yardmaps.lua';link.target='_blank';link.rel='noopener noreferrer';area.append(link);
    } else if(mode==='convert') {
      const type=el('select');type.setAttribute('aria-label','Reusable tweak code type');for(const [value,label]of [['tweakdefs','Definition code · tweakdefs'],['tweakunits','Unit table · tweakunits']]){const option=el('option','',label);option.value=value;type.append(option);}type.value=draftType;type.addEventListener('change',()=>draftType=type.value);area.append(type);const text=textBox(draft,'Lua or encoded tweak code'),bar=el('div','toolbar');text.addEventListener('input',()=>draft=text.value);
      for(const [label,action]of [['Encode Base64',()=>{text.value=encodeLua(text.value);draft=text.value;}],['Decode Base64',()=>{const m=text.value.trim().match(/^!?bset\s+tweak\w*\s+(\S+)$/i);text.value=decodeLua(m?m[1]:text.value.trim());draft=text.value;}],['Minify Lua',()=>{text.value=minifyLua(text.value);draft=text.value;}],['Format Lua',()=>{text.value=formatLua(text.value);draft=text.value;}],['Check Lua',()=>{validateLua(text.value);message.textContent='Lua syntax is valid. Gameplay still needs an in-game test.';}],['Copy',e=>copy(text.value,e.currentTarget)],['Download Lua',()=>download('custom-tweak.lua',text.value)],['Save reusable tweak',()=>{validateLua(text.value);if(draftType==='tweakunits')window.luaparse.parse('return '+text.value,{luaVersion:'5.1'});const name=window.prompt('Name for this tweak');if(!name?.trim())return;tweaks.push({name:name.trim(),source:text.value,type:draftType});localStorage.setItem('nutty-reusable-tweaks-v1',JSON.stringify(tweaks));message.textContent='Tweak saved in this browser.';}]]){const b=el('button','',label);b.addEventListener('click',e=>{try{action(e);}catch{message.textContent='Could not convert this code. Check the complete payload.';}});bar.append(b);}const upload=el('input');upload.type='file';upload.accept='.lua,.txt';upload.setAttribute('aria-label','Import Lua or tweak code file');upload.addEventListener('change',async()=>{if(upload.files[0]){text.value=await upload.files[0].text();draft=text.value;}upload.value='';});area.append(upload,text,bar);
    } else if(mode==='editor') {
      const lines=generate()[0].split('\n'),slots=lines.map(l=>l.match(/^!bset (tweak(?:defs|units)\d*) (\S+)$/i)).filter(m=>m&&m[2]!=='0');
      const select=el('select');select.setAttribute('aria-label','Generated tweak slot');for(const m of slots){const o=el('option','',m[1]);o.value=m[1];select.append(o);}const text=textBox('','Slot Lua source'),bar=el('div','toolbar');
      const load=()=>{const m=slots.find(m=>m[1]===select.value);text.value=m?decodeLua(m[2]):'';};select.addEventListener('change',load);load();
      for(const [label,action]of [['Apply edit',()=>{if(!select.value)throw Error('Choose a slot first.');validateLua(text.value);config.slotEdits||={};config.slotEdits[select.value]=text.value;save();message.textContent='Slot override applied to your generated code.';}],['Reset slot',()=>{if(config.slotEdits)delete config.slotEdits[select.value];save();renderWorkshop();}],['Copy Lua',e=>copy(text.value,e.currentTarget)],['Copy encoded command',e=>copy(slotCommand(select.value,text.value),e.currentTarget)],['Download Lua',()=>download(select.value+'.lua',text.value)]]){const b=el('button','',label);b.addEventListener('click',e=>{try{action(e);}catch(error){message.textContent=error.message;}});bar.append(b);}area.append(el('p','hint','Edits override this slot until you reset it. Sliders continue to update other slots.'),select,text,bar);
    } else {
      const list=el('div','library-grid');for(const [i,t]of tweaks.entries()){const card=el('article','library-card');card.append(el('h3','',t.name));const view=el('button','','Edit / convert');view.addEventListener('click',()=>{draft=t.source;draftType=t.type||'tweakdefs';mode='convert';renderWorkshop();});const use=el('button','primary','Include code');use.addEventListener('click',()=>{config.customTweaks||=[];config.customTweaks.push({slot:(t.type==='tweakunits'?'tweakunits8':'tweakdefs8'),source:t.source});save();message.textContent='Included in the generated code.';});const remove=el('button','','Delete saved tweak');remove.addEventListener('click',()=>{tweaks.splice(i,1);localStorage.setItem('nutty-reusable-tweaks-v1',JSON.stringify(tweaks));renderWorkshop();});card.append(view,use,remove);list.append(card);}area.append(list);if(!tweaks.length)area.append(el('p','hint','Save a tweak from Lua / Base64 to keep it here.'));
    }
  }
  tools.querySelectorAll('[data-workshop]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.workshop;renderWorkshop();}));
  // Start presets set every related numeric value, then users can adjust sliders.
  const oldRenderGame=renderGame;
  renderGame=function(){oldRenderGame();const start=document.getElementById('setting-Start');start.addEventListener('change',()=>{const values={'No Rush':[3,4,3],'No Rush Solo':[3,3,2.7],'Zero Grace':[3,3,.1],Surrounded:[3,6,3]}[config.start];if(values){[config.values.raptor_spawncountmult,config.values.raptor_firstwavesboost,config.values.raptor_graceperiodmult]=values;renderSliders();save();}});};
  SLIDERS.find(s=>s[0]==='multiplier_builddistance')[2]=.5;
  document.getElementById('reset').addEventListener('click',()=>{renderExtras();renderWorkshop();});
  document.getElementById('reset-tweaks').addEventListener('click',()=>renderExtras());
  const oldRenderAll=renderAll;renderAll=function(){oldRenderAll();renderExtras();};
  renderAll();renderWorkshop();
})();
