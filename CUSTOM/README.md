# Poke-A-Byte Protected Custom Mappers (`CUSTOM/`)

Custom Poke-A-Byte mappers stored under `CUSTOM/` so Poke-A-Byte's automatic or
manual mapper updater cannot overwrite them.

## `pokemon_emerald_umb_custom_ne.{xml,js}`

- **Display Name in Poke-A-Byte**: `(CUSTOM) pokemon emerald umb custom ne` (Category filter: `CUSTOM`)
- **Mapper Name**: `Pokemon Emerald - UMB Custom NE`
- **Mapper GUID**: `7c4f2a90-8e3b-4d61-9b1e-5a2f8c3d7e10`
- **Poke-A-Byte File ID**: `official_custom_pokemon_emerald_umb_custom_ne`
- **Version**: `1.3.12-umb.1` (Poke-A-Byte syntax `4`, GBA no-encryption layout)

### Included Customizations
- All 104 Ultra Minimum Battles (UMB) required, optional branch, and rival trainer battle defeat toggles under `trainers.ultraMinimumBattles.*`.
- All 37 companion UMB story/event/badge flags under `events.ultraMinimumBattles.*`.
- `vars.starter_mon` (`starterRival` glossary) and updated May/Brendan `trainerClasses` labels naming the Pokémon the **rival actually has** (`TREECKO`/`TORCHIC`/`MUDKIP` on Route 103 & Rustboro; `GROVYLE`/`COMBUSKEN`/`MARSHTOMP` on Route 110, Route 119 & Lilycove).
- Fast Progression memory windows, blackout/whiteout callback detection, and battle telemetry channels compatible with `RSENewLayout`.

### Installation & Overwrite Protection
1. Copy `CUSTOM/pokemon_emerald_umb_custom_ne.xml` and `CUSTOM/pokemon_emerald_umb_custom_ne.js` into:
   `%APPDATA%\PokeAByte\Mappers\CUSTOM\`
2. In Poke-A-Byte, select category **`CUSTOM`** (or `<No filter>`) and load **`(CUSTOM) pokemon emerald umb custom ne`**.
3. **Why Poke-A-Byte updates cannot overwrite this mapper**:
   - Poke-A-Byte's `MapperUpdateManager` matches updates strictly by exact relative path against upstream `PokeAByte/mappers/mapper_tree.json` (`ST/`, `STANDARD/`, `DEPRECATED/`, `EXPERIMENTAL/`).
   - `CUSTOM/pokemon_emerald_umb_custom_ne.xml` does not exist in upstream `PokeAByte/mappers`, is never flagged as outdated, and is never touched even when clicking **Update all**.
   - Keeping the files inside `%APPDATA%\PokeAByte\Mappers\CUSTOM\` also stays inside Jint's `ScriptRoot` (`%APPDATA%\PokeAByte\Mappers`) so the companion `.js` module loads cleanly.
