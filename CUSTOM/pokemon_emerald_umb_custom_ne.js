// @ts-ignore
const variables = __variables;
// @ts-ignore
const state = __state;
// @ts-ignore
const memory = __memory;
// @ts-ignore
const mapper = __mapper;
// @ts-ignore
__console;

function getValue(path) {
    // @ts-ignore
    const property = mapper.properties[path];
    if (!property) {
        throw new Error(`${path} is not defined in properties.`);
    }
    return property.value;
}
function setValue(path, value) {
    // @ts-ignore
    const property = mapper.properties[path];
    if (!property) {
        throw new Error(`${path} is not defined in properties.`);
    }
    property.value = value;
}
function readPlayerDataFunction(obj) {
    //Due to how the player data works for emerald, a pointer is stored in 0x03005D90 (IWRAM) which tells us
    //where the player data is located in EWRAM. I could be wrong, however, I believe the data in the EWRAM is
    //swapped out during transitions and then reinserted at different locations which is why we need to first
    //grab the pointer
    const addr = obj.pointerAddress;
    const offset = obj.pointerAddressOffset;
    if(addr != null) {
        const memoryAddress = memory.defaultNamespace.get_uint32_le(addr)
        if(memoryAddress === 0x00)
            return;
        obj.address = memoryAddress+offset;
    }
}

export function hasBattleOutcome(value) {
    return value !== null && value !== undefined && value !== 0 && value !== '0' && value !== '';
}

export function normalizeBattleOutcome(value) {
    switch (String(value == null ? '' : value).trim().toUpperCase()) {
        case 'WON':
        case 'WIN':
            return 'Win';
        case 'LOST':
        case 'LOSE':
        case 'LOSS':
            return 'Lose';
        case 'CAUGHT':
            return 'Caught';
        case 'DRAW':
        case 'RAN':
        case 'PLAYER_TELEPORTED':
        case 'POKEMON_FLED':
        case 'NO_SAFARI_BALLS':
        case 'FORFEITED':
        case 'POKEMON_TELEPORTED':
            return 'Flee';
        default:
            return null;
    }
}

// Source-sized function and initializer matches across the offline ROM audit.
// These are exact pairs: callbacks from different builds must not combine.
export const BATTLE_CALLBACK_PAIRS = [
    [0x08039eed, 0x0803841d], // current standard / ABRA
    [0x08039ee9, 0x08038419], // older custom builds
    [0x08039ef1, 0x08038421], // retail-shaped builds
    [0x08039ff1, 0x08038521], // Pikachu all-abilities
    [0x08039f41, 0x08038471], // Omni Mew and Omni Mew All Abilities
];

// Audited CB2_WhiteOut callback addresses across Emerald ROM families
// (each sits at CB2_Overworld + 0xFC; DoWhiteOut halves money at frame 120).
export const WHITEOUT_CALLBACKS = [
    0x08085c11, // current standard / ABRA / NE
    0x08085c31, // older custom builds
    0x08085c35, // retail-shifted custom builds
    0x08085c39, // retail / pokeemerald-master
    0x08086731, // Pikachu all-abilities
    0x080868cd, // Omni Mew and Omni Mew All Abilities
];

export function isWhiteoutCallback(callback2) {
    const numeric = callbackNumber(callback2);
    return numeric !== null && WHITEOUT_CALLBACKS.includes(numeric >>> 0);
}

function isFiniteNumber(value) {
    return typeof value === 'number' && value === value && value !== Infinity && value !== -Infinity;
}

function callbackNumber(value) {
    if (isFiniteNumber(value)) return value;
    const parsed = Number(value);
    return isFiniteNumber(parsed) ? parsed : null;
}

export function classifyCallbackState(callback1, callback2) {
    const callback1Label = String(callback1 == null ? '' : callback1).trim().toLowerCase();
    const callback2Label = String(callback2 == null ? '' : callback2).trim().toLowerCase();
    const callback1Number = callback1 == null || callback1Label === '' || callback1Label === 'null'
        ? null : callbackNumber(callback1);
    const callback2Number = callback2 == null || callback2Label === '' || callback2Label === 'null'
        ? null : callbackNumber(callback2);
    const callback1Null = callback1 === null || callback1 === undefined || callback1 === '' ||
        callback1Label === 'null' || callback1Number === 0;
    const callback2Null = callback2 === null || callback2 === undefined || callback2 === '' ||
        callback2Label === 'null' || callback2Number === 0;
    if (callback1Number !== null || callback2Number !== null) {
        if (BATTLE_CALLBACK_PAIRS.some(pair =>
            pair[0] === callback1Number && pair[1] === callback2Number)) return 'Battle';
        if (callback1Null && callback2Null) return 'No Pokemon';
        return 'Overworld';
    }
    // Semantic labels support legacy callers only when no numeric pointer is
    // available. Raw zero/unknown pointers cannot be upgraded by a label.
    if (callback1Label === 'battle' &&
        (callback2Label === 'battle' || callback2Label === 'battlemaincb2')) return 'Battle';
    if (callback1Null && callback2Null) return 'No Pokemon';
    return 'Overworld';
}

export function derivePartyState(signals = {}) {
    const teamCountKnown = signals.teamCount !== null &&
        signals.teamCount !== undefined &&
        signals.teamCount !== '';
    const teamCount = Number(signals.teamCount);
    const teamLevelKnown = signals.teamLevel !== null &&
        signals.teamLevel !== undefined &&
        signals.teamLevel !== '';
    const teamLevel = Number(signals.teamLevel);
    const speciesLabel = String(signals.teamSpecies == null ? '' : signals.teamSpecies).trim().toLowerCase();
    const speciesPresent = speciesLabel !== '' &&
        speciesLabel !== '0' &&
        speciesLabel !== 'none' &&
        speciesLabel !== 'no pokemon' &&
        speciesLabel !== 'unknown';

    // Positive evidence is additive. A torn teamCount=0 read must never veto a
    // still-valid level or species from the same memory frame.
    if ((teamCountKnown && isFiniteNumber(teamCount) && teamCount > 0) ||
        (teamLevelKnown && isFiniteNumber(teamLevel) && teamLevel > 0) ||
        speciesPresent) {
        return 'Present';
    }

    if (teamCountKnown && isFiniteNumber(teamCount) && teamCount === 0) {
        return 'Absent';
    }

    return 'Unknown';
}

export function deriveDmaState(signals = {}) {
    const values = [signals.dma1, signals.dma2, signals.dma3].map(callbackNumber);
    if (values.every(value => value !== null && value > 0)) return 'Ready';
    if (values.every(value => value === 0)) return 'Reset';
    if (values.some(value => value !== null)) return 'Transition';
    return 'Unknown';
}

function makeStateDecision(gameState, source, callbackState, partyState, dmaState) {
    return {
        state: gameState,
        source,
        callbackState,
        partyState,
        dmaState,
    };
}

export function deriveGamestateDecision(signals = {}) {
    const partyState = derivePartyState(signals);
    const dmaState = deriveDmaState(signals);
    const callbackState = classifyCallbackState(signals.callback1, signals.callback2);

    // Canonical three-state truth table:
    // 1. The exact Battle/Battle callback pair is Battle, regardless of party
    //    reads that may be transient while battle memory is changing.
    // 2. Null/null callbacks are No Pokemon.
    // 3. Outside Battle, a confirmed empty party is No Pokemon.
    // 4. Every other callback combination is Overworld.
    if (callbackState === 'Battle') {
        return makeStateDecision('Battle', 'callbacks:battle+battle', callbackState, partyState, dmaState);
    }
    if (callbackState === 'No Pokemon') {
        return makeStateDecision('No Pokemon', 'callbacks:null+null', callbackState, partyState, dmaState);
    }
    if (partyState === 'Absent') {
        return makeStateDecision('No Pokemon', 'party:absent', callbackState, partyState, dmaState);
    }
    return makeStateDecision('Overworld', 'callbacks:other', callbackState, partyState, dmaState);
}

export function deriveGamestate(signals = {}) {
    return deriveGamestateDecision(signals).state;
}

export function getGamestateDecision() {
    return deriveGamestateDecision({
        teamCount: getValue('player.teamCount'),
        teamLevel: getValue('player.team.0.level'),
        teamSpecies: getValue('player.team.0.species'),
        // The glossary-backed properties may resolve an unknown hacked-ROM
        // callback address to null. Classify the actual pointers from this
        // memory frame so an acquired party is not hidden as No Pokemon.
        callback1: memory.defaultNamespace.get_uint32_le(0x030022c0),
        callback2: memory.defaultNamespace.get_uint32_le(0x030022c4),
        dma1: getValue('pointers.dma1'),
        dma2: getValue('pointers.dma2'),
        dma3: getValue('pointers.dma3'),
    });
}

export function getGamestate() {
    return getGamestateDecision().state;
}

export function getBattleOutcome() {
    const outcome_flags = getValue('battle.turnInfo.battleOutcome');
    return normalizeBattleOutcome(outcome_flags);
}

function updateTrainerIdentityAddresses() {
    const callback1 = memory.defaultNamespace.get_uint32_le(0x030022c0);
    const callback2 = memory.defaultNamespace.get_uint32_le(0x030022c4);
    const pikachuBattle = callback1 === 0x08039ff1 &&
        (callback2 === 0x08038521 ||
            (memory.defaultNamespace.get_uint16_le(0x030026f8) & 0x0200) !== 0);
    const originalBattle = BATTLE_CALLBACK_PAIRS.some(pair =>
        pair[0] !== 0x08039ff1 && pair[0] === callback1 && pair[1] === callback2);
    if (pikachuBattle) state.rseTrainerIdentityBase = 0x02038be6;
    else if (originalBattle || (callback1 === 0 && callback2 === 0)) {
        state.rseTrainerIdentityBase = 0x02038bca;
    }
    // The Pikachu ROM's native trainer-parameter tables point 0x1c past the
    // original layout. The old address can contain 257 (Walter) indefinitely.
    // Rebind both labels and IDs before normal property decoding, so display,
    // scoring and logs all consume the same identity. Retain the selected base
    // through nonbattle/outcome frames. The audited Pikachu CB1 is unique and
    // stays installed during battle menus; the native inBattle bit permits a
    // mid-menu attachment without treating the menu as the visible Battle scene.
    // No guessed ID or extra polling is used.
    const base = state.rseTrainerIdentityBase || 0x02038bca;
    const fields = [['opponentA', 0], ['opponentAId', 0],
        ['opponentB', 2], ['opponentBId', 2], ['partnerId', 4]];
    for (const [name, offset] of fields) {
        const property = mapper.properties['battle.trainer.' + name];
        if (property && Number(property.address) !== base + offset) {
            property.address = base + offset;
        }
    }
}

function publishBadgeMasks(saveBlock1) {
    const obedience = mapper.properties['player.obedienceBadgeMask'];
    const stat = mapper.properties['player.statBadgeMask'];
    if (!obedience && !stat) return;
    let earned = null;
    // SaveBlock1.flags starts at 0x1270. FLAG_BADGE01_GET through
    // FLAG_BADGE08_GET (0x867–0x86E) occupy bits 7–14 of this aligned word.
    const flagsOffset = 0x137C;
    if (isFiniteNumber(saveBlock1) && saveBlock1 % 4 === 0 &&
        saveBlock1 >= 0x02000000 && saveBlock1 <= 0x02040000 - flagsOffset - 2) {
        try {
            const flags = memory.defaultNamespace.get_uint16_le(saveBlock1 + flagsOffset);
            if (isFiniteNumber(flags) && flags % 1 === 0 && flags >= 0 && flags <= 0xFFFF) {
                // A badge's bit position is its badge number minus one.
                earned = (flags >>> 7) & 0xFF;
            }
        } catch (_) {
            // Unknown until the current save block can be read again.
        }
    }
    if (obedience) obedience.value = earned === null ? null : earned & 0xAA;
    if (stat) stat.value = earned === null ? null : earned & 0x55;
}

export function preprocessor() {
    variables.reload_addresses = false;
    updateTrainerIdentityAddresses();
    // Hacked ROMs may relocate SaveBlock2. Keep the public 16-bit playerId and
    // names tied to its current pointer; trainerId exposes the full OT value.
    // A zero/invalid pointer during reset must never rebind a writable identity
    // property to address zero. Retain the last valid base until it returns.
    const dmaB = memory.defaultNamespace.get_uint32_le(0x3005D90);
    const validSaveBlock2 = value => isFiniteNumber(value) && value % 4 === 0 &&
        value >= 0x02000000 && value <= 0x02040000 - 14;
    const identityBase = validSaveBlock2(dmaB) ? dmaB
        : validSaveBlock2(variables.dma_b) ? variables.dma_b : 0x02024A54;
    if (variables.dma_b !== identityBase) {
        variables.dma_b = identityBase;
        variables.reload_addresses = true;
    }
    // An addressless property is read-only in PokeAByte. Expose the full ID
    // without making the four-byte trainer/secret identity writable through it.
    setValue('player.trainerId', validSaveBlock2(dmaB)
        ? memory.defaultNamespace.get_uint32_le(dmaB + 10) : null);
    const base_ptr = memory.defaultNamespace.get_uint32_le(0x3005D8C);
    publishBadgeMasks(base_ptr);
    if (base_ptr != 0) {
        variables.dma_a = memory.defaultNamespace.get_uint32_le(0x3005D8C);
        variables.dma_c = memory.defaultNamespace.get_uint32_le(0x3005D94);
        variables.quantity_decryption_key = memory.defaultNamespace.get_uint16_le(variables.dma_b + 172);
        variables.player_id = memory.defaultNamespace.get_uint16_le(variables.dma_b + 10);
        variables.first_item_type = memory.defaultNamespace.get_uint16_le(variables.dma_a + 1376);
        variables.second_item_type = memory.defaultNamespace.get_uint16_le(variables.dma_a + 1380);
    }

    // Always publish state, even while the save-block DMA pointers are zero or
    // rotating. The previous early return left the last battle state stuck.
    const decision = getGamestateDecision();
    state.lastGamestate = decision.state;
    setValue('meta.state', decision.state);
    setValue('meta.stateSource', decision.source);
    setValue('meta.callbackState', decision.callbackState);
    setValue('meta.partyState', decision.partyState);
    setValue('meta.dmaState', decision.dmaState);
    setValue('battle.outcome', getBattleOutcome());
    publishBattleTelemetrySample();
}

// These reads describe a mapper processing cycle. They deliberately do not claim
// to be the emulator's atomic publication/frame, nor select a ROM from an ID.
// Keep this additive so older installed mapper definitions still work.
function publishBattleTelemetrySample() {
    const sample = mapper.properties['battleTelemetry.sample'];
    const obedienceFlags = mapper.properties['battle.type.obedienceFlags'];
    if (!sample && !obedienceFlags) return;
    const battleFlags = memory.defaultNamespace.get_uint32_le(0x02022FEC);
    if (obedienceFlags) obedienceFlags.value = battleFlags;
    if (!sample) return;
    if (!state.rseBattleTelemetryEpoch) {
        state.rseBattleTelemetryEpoch = String(Date.now()) + '-' + String(Math.random()).slice(2);
        state.rseBattleTelemetryCycle = 0;
    }
    state.rseBattleTelemetryCycle = (state.rseBattleTelemetryCycle || 0) + 1;
    const read16 = address => memory.defaultNamespace.get_uint16_le(address);
    const read32 = address => memory.defaultNamespace.get_uint32_le(address);
    const roles = base => ({
        opponentA: read16(base), opponentB: read16(base + 2), partner: read16(base + 4),
    });
    // gMain.inBattle is bit 1 at +0x439. Unlike BATTLE_TYPE_IS_MASTER,
    // it survives battle menus/evolution and clears at actual battle exit.
    const inBattle = (read16(0x030026f8) & 0x0200) !== 0;
    const sceneState = getValue('meta.state');
    const rawCallback2 = read32(0x030022C4);
    const facts = {
        callback1: read32(0x030022C0), callback2: rawCallback2,
        isWhiteout: isWhiteoutCallback(rawCallback2),
        battleFlags,
        outcome: getValue('battle.outcome'), state: sceneState,
        inBattle,
        physicalState: inBattle ? 'Battle' : (sceneState === 'No Pokemon' ? 'No Pokemon' : 'Overworld'),
        stock: roles(0x02038BCA), weedleAllAbilities: roles(0x02038BE6),
    };
    const signature = JSON.stringify(facts);
    const now = Date.now();
    // Avoid a new SignalR update at every 5ms mapper poll when all facts are
    // unchanged. Physical/identity changes still publish immediately.
    if (signature === state.rseBattleTelemetrySignature && now >= state.rseBattleTelemetryAt
        && now - state.rseBattleTelemetryAt < 50) return;
    state.rseBattleTelemetrySignature = signature;
    state.rseBattleTelemetryAt = now;
    setValue('battleTelemetry.sample', JSON.stringify({
        schema: 'rse.mapper-battle-sample.v1',
        mapperEpochId: state.rseBattleTelemetryEpoch,
        cycle: state.rseBattleTelemetryCycle,
        observedAtUtc: new Date(now).toISOString(),
        clock: 'mapper-preprocessor-cycle',
        emulatorPublication: null,
        emulatorPublicationUnavailableReason: 'Mapper API does not expose the emulator publication counter',
        ...facts,
    }));
}

export { };
