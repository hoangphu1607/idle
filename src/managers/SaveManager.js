import items, { getQualityMultiplier, getItemLevelMultiplier } from "../assets/data/item.js";
import { HERO_SKILL_INFO, CLASS_LABELS, HERO_PASSIVE_INFO } from "../assets/data/heroSkills.js";

export default class SaveManager {

    static STORAGE_KEY = "idle_game_save";

    static VERSION = 1;

    /**
     * Tạo dữ liệu save mặc định cho người chơi mới
     */
    static createDefaultSave() {

        return {
            version: this.VERSION,

            player: {
                gold: 0,
                diamond: 0
            },

            progress: {
                stage: 1,
                wave: 1
            },

            heroes: {
                1: {
                    unlocked: true
                }
            },

            idleDeployments: {},

            inventory: [],

            settings: {
                music: true,
                sound: true
            },

            lastSaveTime: Date.now()
        };
    }

    /**
     * Lưu toàn bộ dữ liệu game
     */
    static save(data) {

        try {

            const saveData = {
                ...data,
                version: this.VERSION,
                lastSaveTime: Date.now()
            };

            localStorage.setItem(
                this.STORAGE_KEY,
                JSON.stringify(saveData)
            );

            return true;

        } catch (error) {

            console.error(
                "SaveManager: Cannot save game",
                error
            );

            return false;
        }
    }

    /**
     * Load dữ liệu game
     *
     * Nếu chưa có save:
     * → tạo dữ liệu mới
     */
    static load() {

        try {

            const rawData = localStorage.getItem(
                this.STORAGE_KEY
            );

            if (!rawData) {

                const newSave = this.createDefaultSave();

                this.save(newSave);

                return newSave;
            }

            const saveData = JSON.parse(rawData);

            return this.migrate(saveData);

        } catch (error) {

            console.error(
                "SaveManager: Cannot load save data",
                error
            );

            const newSave = this.createDefaultSave();

            this.save(newSave);

            return newSave;
        }
    }

    // SaveManager.js
    static loadHeroes(defaultHeroes = []) {
        const saveData = this.load();
        const savedHeroes = saveData.heroes || {};

        return defaultHeroes.map((hero) => {
            const savedHero = savedHeroes[String(hero.id)] || {};

            return {
                ...hero, // skills, stats, role... luôn lấy từ heroes.js
                unlocked: (
                    Number(hero.id) === 1 ||
                    String(hero.name).toLowerCase() === "mace" ||
                    savedHero.unlocked === true
                ),
                level: savedHero.level ?? hero.level ?? 1,
                experience: savedHero.experience ?? hero.experience ?? 0,
                equipment: savedHero.equipment ?? {},
                passives: savedHero.passives ?? {},
            };
        });
    }

    static getHeroUnlockCost(newHeroCount) {
        const count = Math.max(1, Number(newHeroCount) || 1);
        return count === 1 ? 100 : 500;
    }

    static getNextNewHeroCount() {
        const saveData = this.load();
        const unlockedNonDefaultHeroes = Object.entries(saveData.heroes || {}).filter(
            ([heroId, hero]) =>
                Number(heroId) !== 1 &&
                hero?.unlocked === true
        ).length;

        return unlockedNonDefaultHeroes + 1;
    }

    static unlockHero(heroId) {
        const saveData = this.load();
        const heroKey = String(heroId);
        const unlockCost = this.getHeroUnlockCost(this.getNextNewHeroCount());

        saveData.heroes ||= {};
        saveData.heroes[heroKey] ||= {};

        if (Number(heroId) === 1) {
            saveData.heroes[heroKey].unlocked = true;
            this.save(saveData);
            return { success: true, alreadyUnlocked: true, gold: Number(saveData.player.gold || 0) };
        }

        if (saveData.heroes[heroKey].unlocked === true) {
            return { success: true, alreadyUnlocked: true, gold: Number(saveData.player.gold || 0) };
        }

        const gold = Number(saveData.player.gold || 0);
        if (gold < unlockCost) {
            return { success: false, reason: "insufficient-gold", gold };
        }

        saveData.player.gold = gold - unlockCost;
        saveData.heroes[heroKey].unlocked = true;

        if (!this.save(saveData)) {
            return { success: false, reason: "save-failed", gold };
        }

        return { success: true, gold: saveData.player.gold };
    }

    static deployHeroes(mapId, deployment) {
        if (!mapId || !deployment) return false;
        const heroes = (deployment.heroes || []).filter((hero) =>
            hero && hero.id !== undefined && hero.id !== null
        );
        if (heroes.length === 0) return false;
        const allowedDifficulties = ["easy", "normal", "hard", "hell"];
        const requestedDifficulty = String(deployment.difficulty || "normal").toLowerCase();
        const difficulty = allowedDifficulties.includes(requestedDifficulty)
            ? requestedDifficulty
            : "normal";

        const saveData = this.load();
        saveData.idleDeployments ||= {};
        saveData.idleDeployments[String(mapId)] = {
            mapId: String(mapId),
            mapName: deployment.mapName || String(mapId),
            content: deployment.content,
            difficulty,
            active: true,
            heroes: heroes.map((hero) => ({
                ...hero,
                teamPosition: hero.teamPosition
                    ? { ...hero.teamPosition }
                    : null
            })),
            deployedAt: Date.now()
        };

        return this.save(saveData);
    }

    static getDeployment(mapId) {
        if (!mapId) return null;
        const saveData = this.load();
        const deployment = saveData.idleDeployments?.[String(mapId)];
        if (
            !deployment ||
            deployment.active !== true ||
            deployment.mapId !== String(mapId) ||
            !Array.isArray(deployment.heroes) ||
            deployment.heroes.length === 0 ||
            deployment.heroes.some((hero) =>
                !hero || hero.id === undefined || hero.id === null
            )
        ) {
            return null;
        }
        return JSON.parse(JSON.stringify(deployment));
    }

    static clearDeployment(mapId) {
        if (!mapId) return false;

        const saveData = this.load();
        if (!saveData.idleDeployments?.[String(mapId)]) return true;

        delete saveData.idleDeployments[String(mapId)];
        return this.save(saveData);
    }

    static getActiveDeployedHeroIds() {
        const saveData = this.load();
        const deployments = saveData.idleDeployments || {};
        const heroIds = new Set();

        Object.entries(deployments).forEach(([mapId, deployment]) => {
            if (
                !deployment ||
                deployment.active !== true ||
                deployment.mapId !== mapId ||
                !Array.isArray(deployment.heroes)
            ) {
                return;
            }

            deployment.heroes.forEach((hero) => {
                if (hero?.id !== undefined && hero?.id !== null) {
                    heroIds.add(String(hero.id));
                }
            });
        });

        return heroIds;
    }

    /**
     * Kiểm tra người chơi đã có save hay chưa
     */
    static hasSave() {

        return localStorage.getItem(
            this.STORAGE_KEY
        ) !== null;
    }

    /**
     * Xóa toàn bộ dữ liệu save
     */
    static clear() {

        localStorage.removeItem(
            this.STORAGE_KEY
        );
    }

    /**
     * Cập nhật một phần dữ liệu save
     *
     * Ví dụ:
     * SaveManager.update({
     *     player: {
     *         gold: 1000
     *     }
     * });
     */
    static update(data) {

        const currentSave = this.load();

        const newSave = {
            ...currentSave,
            ...data,
            lastSaveTime: Date.now()
        };

        return this.save(newSave);
    }

    /**
     * Cập nhật một giá trị sâu bên trong save
     *
     * Ví dụ:
     *
     * SaveManager.set("player.gold", 1000);
     *
     * SaveManager.set(
     *     "heroes.mace.level",
     *     10
     * );
     */
    static set(path, value) {

        const saveData = this.load();

        const keys = path.split(".");

        let current = saveData;

        for (let i = 0; i < keys.length - 1; i++) {

            const key = keys[i];

            if (
                current[key] === undefined ||
                current[key] === null
            ) {
                current[key] = {};
            }

            current = current[key];
        }

        current[keys[keys.length - 1]] = value;

        return this.save(saveData);
    }

    /**
     * Lấy một giá trị trong save
     *
     * Ví dụ:
     *
     * SaveManager.get("player.gold");
     *
     * SaveManager.get("heroes.mace.level");
     */
    static get(path, defaultValue = null) {

        const saveData = this.load();

        const keys = path.split(".");

        let current = saveData;

        for (const key of keys) {

            if (
                current === undefined ||
                current === null ||
                current[key] === undefined
            ) {
                return defaultValue;
            }

            current = current[key];
        }

        return current;
    }

    /**
     * Migration dữ liệu save
     *
     * Dùng khi thay đổi cấu trúc save trong tương lai.
     */
    static migrate(saveData) {

        if (!saveData.version) {
            saveData.version = 1;
        }
        if (!saveData.idleDeployments || typeof saveData.idleDeployments !== "object") {
            saveData.idleDeployments = {};
        }
        saveData.heroes ||= {};
        saveData.heroes["1"] ||= {};
        saveData.heroes["1"].unlocked = true;

        // Sau này:
        //
        // if (saveData.version === 1) {
        //     saveData = this.migrateV1ToV2(saveData);
        // }
        //
        // if (saveData.version === 2) {
        //     saveData = this.migrateV2ToV3(saveData);
        // }

        saveData.version = this.VERSION;

        return saveData;
    }

    static getHeroEquipment(heroId) {
        const savedHero = this.loadHero(heroId) || {};
        return savedHero.equipment || {};
    }

    static getEffectiveHero(hero) {
        if (!hero) {
            return hero;
        }

        const equipment = this.getHeroEquipment(hero.id);
        const savedHero = this.loadHero(hero.id) || {};
        const passives = savedHero.passives || {};
        const bonusStats = {
            attack_physical: 0,
            attack_magic: 0,
            armor: 0,
            defense: 0,
            magic_resistance: 0,
            hp: 0,
            mp: 0,
            speed: 0,
            threat: 0
        };

        Object.values(equipment).forEach((entry) => {
            const normalizedEntry = typeof entry === "string"
                ? { itemId: entry, quality: "Nomal" }
                : (entry || {});

            const itemId = normalizedEntry.itemId;

            if (!itemId) {
                return;
            }

            const itemData = items.find((item) => item.id === itemId);

            if (!itemData || !itemData.stats) {
                return;
            }

            const qualityMultiplier = getQualityMultiplier(normalizedEntry.quality ?? "Nomal");
            const itemLevel = Number(normalizedEntry.level ?? itemData.level ?? itemData.requiredLevel ?? 1);
            const itemLevelMultiplier = getItemLevelMultiplier(itemLevel);

            Object.entries(itemData.stats).forEach(([key, value]) => {
                if (bonusStats[key] !== undefined) {
                    bonusStats[key] += (Number(value) || 0) * qualityMultiplier * itemLevelMultiplier;
                }
            });
        });

        Object.entries(passives).forEach(([passiveId, levelValue]) => {
            const passiveLevel = Number(levelValue) || 0;
            if (passiveLevel <= 0) {
                return;
            }

            const passiveInfo = HERO_PASSIVE_INFO[passiveId] || {};
            const effect = passiveInfo.effect || {};
            const baseArmor = Number(hero.armor ?? hero.defense ?? 0);
            const baseDefense = Number(hero.defense ?? hero.armor ?? 0);
            const baseMagicResistance = Number(hero.magic_resistance ?? 0);
            const baseAttackMagic = Number(hero.attack_magic ?? 0);
            const baseHp = Number(hero.hp ?? 0);

            switch (passiveId) {
                case "mace_passive":
                    {
                        // Defense Mastery tăng toàn bộ chỉ số phòng thủ hiện có, gồm cả
                        // chỉ số gốc và chỉ số cộng từ trang bị.
                        const armorBoost = (baseArmor + bonusStats.armor) * passiveLevel * (effect.increaseArmor ?? 0.01);
                        const defenseBoost = (baseDefense + bonusStats.defense) * passiveLevel * (effect.increaseArmor ?? 0.01);
                        const magicResBoost = (baseMagicResistance + bonusStats.magic_resistance) * passiveLevel * (effect.increaseMagicResistance ?? 0.01);
                        bonusStats.armor += armorBoost;
                        bonusStats.defense += defenseBoost;
                        bonusStats.magic_resistance += magicResBoost;
                        break;
                    }
                case "mage_passive":
                    {
                        const attackMagicBoost = baseAttackMagic * passiveLevel * (effect.increaseAttackMagic ?? 0.01);
                        bonusStats.attack_magic += attackMagicBoost;
                        break;
                    }
                case "nature_passive":
                    {
                        const hpBoost = baseHp * passiveLevel * (effect.increaseHp ?? 0.01);
                        bonusStats.hp += hpBoost;
                        break;
                    }
                default:
                    break;
            }
        });

        const baseArmor = Number(hero.armor ?? hero.defense ?? 0);
        const baseDefense = Number(hero.defense ?? hero.armor ?? 0);

        return {
            ...hero,
            attack_physical: Math.round(Number(hero.attack_physical || 0) + bonusStats.attack_physical),
            attack_magic: Math.round(Number(hero.attack_magic || 0) + bonusStats.attack_magic),
            armor: Math.round(baseArmor + bonusStats.armor),
            defense: Math.round(baseDefense + bonusStats.defense),
            magic_resistance: Math.round(Number(hero.magic_resistance || 0) + bonusStats.magic_resistance),
            hp: Math.round(Number(hero.hp || 0) + bonusStats.hp),
            maxHp: Math.round(Number(hero.maxHp ?? hero.hp ?? 0) + bonusStats.hp),
            mp: Math.round(Number(hero.mp || 0) + bonusStats.mp),
            maxMp: Math.round(Number(hero.maxMp ?? hero.mp ?? 0) + bonusStats.mp),
            speed: Math.round(Number(hero.speed || 100) + bonusStats.speed),
            threat: Math.round(Number(hero.threat || 1) + bonusStats.threat),
        };
    }

    static loadHero(heroId) {

        const saveData = this.load();

        return saveData.heroes[String(heroId)] || null;

    }
}