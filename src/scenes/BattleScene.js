import BaseScene from "./base/BaseScene.js";
import Phaser from "phaser";
import BattleGrid from "../objects/BattleGrid.js";
import { STAGES_BY_MAP } from "../assets/data/stages.js";
import SaveManager from "../managers/SaveManager.js";
import Inventory from "../managers/Inventory.js";
import HeroDetailPopup from "./HeroDetailPopup.js";
import { MAP_BACKGROUNDS } from "../assets/data/mapConfigs.js";

export default class BattleScene extends BaseScene {
    constructor() {
        super("BattleScene");
    }
    init(data) {
        this.heroes = (data.heroes || []).map((hero) => SaveManager.getEffectiveHero(hero));
        this.content = data.content;
        const allowedDifficulties = ["easy", "normal", "hard", "hell"];
        const requestedDifficulty = String(data.difficulty || "normal").toLowerCase();
        this.difficulty = allowedDifficulties.includes(requestedDifficulty)
            ? requestedDifficulty
            : "normal";
        this.mapId = data.mapId || "jungle";
        this.mapName = data.mapName || this.mapId;
        if (data.heroes?.length) {
            SaveManager.deployHeroes(this.mapId, {
                mapName: this.mapName,
                content: this.content,
                difficulty: this.difficulty,
                heroes: this.heroes
            });
        }
        this.stages = STAGES_BY_MAP[this.mapId] || STAGES_BY_MAP.jungle;
        this.stageQueue = [];
        this.lastStage = null;
        this.currentStage = null;
        this.waveIndex = 0;
        this.isTransitioning = false;
        this.damageTotals = new Map();
        this.victoryShown = false;
        this.mapExited = false;
        this.partyWipeHandled = false;
    }
    create() {
        this.heroDetailPopup = new HeroDetailPopup(this);
        this.createBackground();

        this.createBottomNavigation("battle");

        const gridSize = 60;
        const enemyRows = 9;
        const enemyCols = 9;
        const heroRows = 5;
        const rowGap = 10;

        const gridWidth = enemyCols * gridSize;

        const startX = (this.scale.width - gridWidth) / 2;

        const enemyY = 20;
        const dividerHeight = 70;

        // Vị trí thanh giữa
        const enemyGridHeight = enemyRows * gridSize + (enemyRows - 1) * rowGap;
        const dividerY = enemyY + enemyGridHeight + dividerHeight / 2;

        // Grid player bắt đầu ngay dưới thanh
        const playerY = enemyY + enemyGridHeight + dividerHeight + 10;

        // Enemy
        this.enemyGrid = new BattleGrid(
            this,
            startX,
            enemyY,
            gridSize,
            enemyRows,
            enemyCols,
            rowGap,
        );

        // Divider
        // this.add.rectangle(
        //     this.scale.width / 2,
        //     dividerY,
        //     this.scale.width - 80,
        //     dividerHeight,
        //     0x666666,
        // );

        // Player
        this.playerGrid = new BattleGrid(
            this,
            startX,
            playerY,
            gridSize,
            heroRows,
            enemyCols,
            rowGap,
        );

        this.playerGrid.spawnHeroes(this.heroes);
        this.spawnCurrentWave();
        this.createDpsButton();
        this.startCountdown(() => {
            this.initializeSkillCooldown();
            this.startBattle();
        });
        this.createBackButton();
    }

    createDpsButton() {
        const buttonX = this.scale.width - 42;
        const buttonY = 42;

        this.dpsButton = this.add.image(buttonX, buttonY, "btn_check_dps")
            .setDisplaySize(52, 52)
            .setDepth(20)
            .setInteractive({ useHandCursor: true });

        this.dpsPanel = this.add.container(0, 0)
            .setDepth(19)
            .setVisible(false);

        this.dpsButton.on("pointerdown", () => {
            this.dpsPanel.setVisible(!this.dpsPanel.visible);
            this.refreshDpsPanel();
        });
    }

    recordDamage(hero, damage) {
        const currentDamage = this.damageTotals.get(hero) || 0;

        this.damageTotals.set(hero, currentDamage + damage);

        if (this.dpsPanel?.visible) {
            this.refreshDpsPanel();
        }
    }

    refreshDpsPanel() {
        const panelWidth = 230;
        const panelX = Math.max(8, this.scale.width - panelWidth - 64);
        const panelY = 70;
        const rowHeight = 26;
        const entries = [...this.damageTotals.entries()]
            .sort(([, firstDamage], [, secondDamage]) => secondDamage - firstDamage);
        const panelHeight = 48 + Math.max(entries.length, 1) * rowHeight;

        this.dpsPanel.removeAll(true);
        this.dpsPanel.setPosition(panelX, panelY);

        const background = this.add.rectangle(
            0,
            0,
            panelWidth,
            panelHeight,
            0x18212b,
            0.96,
        ).setOrigin(0);
        const title = this.add.text(14, 10, "DPS", {
            fontSize: "20px",
            color: "#f5d98b",
            fontStyle: "bold",
        });

        this.dpsPanel.add([background, title]);

        if (entries.length === 0) {
            this.dpsPanel.add(this.add.text(14, 38, "Chưa có sát thương", {
                fontSize: "15px",
                color: "#c8d0d8",
            }));
            return;
        }

        entries.forEach(([hero, damage], index) => {
            const rowY = 40 + index * rowHeight;
            const name = this.add.text(14, rowY, hero.name, {
                fontSize: "16px",
                color: "#ffffff",
            });
            const total = this.add.text(panelWidth - 14, rowY, String(damage), {
                fontSize: "16px",
                color: "#ffffff",
            }).setOrigin(1, 0);

            this.dpsPanel.add([name, total]);
        });
    }

    spawnCurrentWave() {

        // Chưa có stage hiện tại
        if (!this.currentStage) {

            this.currentStage = this.getRandomStage();

            if (!this.currentStage) {
                return;
            }

            // console.log(
            //     "Random Stage:",
            //     this.currentStage.id
            // );
        }

        const wave =
            this.currentStage.waves[this.waveIndex];

        if (!wave) {

            this.advanceStage();

            return;
        }

        this.enemyGrid.spawnMonsters(wave);
    }

    initializeSkillCooldown() {
        const units = [
            ...this.getAllUnits(this.playerGrid),
            ...this.getAllUnits(this.enemyGrid),
        ];

        const currentTime = this.time.now;

        units.forEach((unit) => {
            unit.skills.forEach((skill) => {
                skill.startBattle(currentTime);
            });
        });
    }

    getAllUnits(grid) {
        const units = [];

        grid.grid.forEach((row) => {
            row.forEach((unit) => {
                if (unit && !unit.dead) {
                    units.push(unit);
                }
            });
        });

        return units;
    }

    alertNearbyMonsters(target, attacker, damage) {
        if (!target.ownerGrid || !attacker) {
            return;
        }

        this.getAllUnits(target.ownerGrid).forEach((monster) => {
            if (
                monster === target ||
                monster.team !== "enemy" ||
                monster.dead
            ) {
                return;
            }

            const dRow = Math.abs(monster.row - target.row);
            const dCol = Math.abs(monster.col - target.col);

            // Kiểm tra 8 ô lân cận (khoảng cách tối đa 1 ô)
            const isAdjacent = Math.max(dRow, dCol) === 1;

            if (!isAdjacent) {
                return;
            }

            const wasPassive = !monster.isAggro;
            monster.isAggro = true;
            monster.addThreat(attacker, damage * attacker.threat);

            // Nếu mob lân cận vừa bị lôi vào giao tranh, cho nó tấn công sau 200ms
            if (wasPassive) {
                this.time.delayedCall(200, () => {
                    if (monster && !monster.dead && typeof this.attack === "function") {
                        this.attack(monster);
                    }
                });
            }
        });
    }

    startBattle() {
        if (this.mapExited) {
            return;
        }
        this.startGridAutoAttack(this.enemyGrid);
        this.startGridAutoAttack(this.playerGrid);
    }

    startGridAutoAttack(grid) {
        grid.grid.forEach((row) => {
            row.forEach((unit) => {
                if (!unit || unit.dead) {
                    return;
                }

                const hasTimers = unit.skillTimers && Object.keys(unit.skillTimers).length > 0;

                if (!hasTimers) {
                    this.startAutoAttack(unit);
                }
            });
        });
    }

    stopGridAutoAttack(grid) {
        if (!grid?.grid) {
            return;
        }

        grid.grid.forEach((row) => {
            row.forEach((unit) => {
                if (!unit) {
                    return;
                }

                Object.values(unit.skillTimers || {}).forEach(({ initialTimer, loopTimer }) => {
                    initialTimer?.remove?.(false);
                    loopTimer?.remove?.(false);
                });

                unit.maceSecondSkillInitialTimer?.remove?.(false);
                unit.maceSecondSkillTimer?.remove?.(false);
                unit.skillTimers = {};
                unit.attackTimer = null;
                unit.initialAttackTimer = null;
                unit.maceSecondSkillInitialTimer = null;
                unit.maceSecondSkillTimer = null;
            });
        });
    }

    exitMap() {
        this.mapExited = true;
        this.stopGridAutoAttack(this.enemyGrid);
        this.stopGridAutoAttack(this.playerGrid);
        SaveManager.clearDeployment(this.mapId);

        if (this.scene.isActive("MenuScene")) {
            this.scene.stop("MenuScene");
        }
        this.scene.stop("BattleScene");
        this.scene.start("MapScene");
    }

    startAutoAttack(unit) {
        if (!unit || unit.dead) {
            return;
        }

        if (unit.skillTimers && Object.keys(unit.skillTimers).length > 0) {
            return;
        }

        unit.skillTimers = unit.skillTimers || {};

        const maceSecondSkill = unit.skills?.find(
            (skill) => skill?.id === "mace_skill_second"
        );

        if (maceSecondSkill) {
            const secondCooldown = (maceSecondSkill.cooldown ?? 10) * 1000;
            const secondInitial = (maceSecondSkill.initialCooldown ?? 0) * 1000;

            const triggerMaceSecondSkill = () => {
                if (!unit || unit.dead || unit.isStunned) {
                    return;
                }

                maceSecondSkill.execute(unit, this);
            };

            if (secondInitial > 0) {
                unit.maceSecondSkillInitialTimer = this.time.delayedCall(
                    secondInitial,
                    () => {
                        triggerMaceSecondSkill();
                        unit.maceSecondSkillTimer = this.time.addEvent({
                            delay: secondCooldown,
                            loop: true,
                            callback: triggerMaceSecondSkill,
                        });
                    }
                );
            } else {
                triggerMaceSecondSkill();
                unit.maceSecondSkillTimer = this.time.addEvent({
                    delay: secondCooldown,
                    loop: true,
                    callback: triggerMaceSecondSkill,
                });
            }
        }

        unit.skills?.forEach((skill, index) => {
            if (skill?.id === "mace_skill_second") {
                return;
            }
            const cooldown = (skill.cooldown ?? 1) * 1000;
            const initialCooldown = (skill.initialCooldown ?? 0) * 1000;

            const useSkill = () => {
                if (!unit || unit.dead) {
                    return;
                }

                if (unit.isStunned) {
                    return;
                }

                skill.execute(unit, this);
            };

            const createLoopTimer = () => {
                const scheduleNextSkill = (delay) => {
                    const loopTimer = this.time.delayedCall(
                        Math.max(0, delay),
                        () => {
                            if (!unit || unit.dead) {
                                return;
                            }

                            const currentTime = this.time.now;

                            if (unit.isStunned) {
                                scheduleNextSkill(
                                    Math.max(1, unit.stunUntil - currentTime)
                                );
                                return;
                            }

                            if (!skill.isReady(currentTime)) {
                                scheduleNextSkill(
                                    skill.nextAvailableTime - currentTime
                                );
                                return;
                            }

                            useSkill();

                            const nextDelay =
                                skill.nextAvailableTime > this.time.now
                                    ? skill.nextAvailableTime - this.time.now
                                    : cooldown;

                            scheduleNextSkill(nextDelay);
                        }
                    );

                    unit.skillTimers[index] = {
                        ...(unit.skillTimers[index] || {}),
                        loopTimer,
                    };

                    if (index === 0) {
                        unit.attackTimer = loopTimer;
                    }
                };

                const nextAvailableDelay =
                    skill.nextAvailableTime > this.time.now
                        ? skill.nextAvailableTime - this.time.now
                        : cooldown;

                scheduleNextSkill(nextAvailableDelay);
            };

            if (initialCooldown > 0) {
                const initialTimer = this.time.delayedCall(initialCooldown, () => {
                    useSkill();
                    createLoopTimer();
                });

                unit.skillTimers[index] = {
                    ...(unit.skillTimers[index] || {}),
                    initialTimer,
                };

                if (index === 0) {
                    unit.initialAttackTimer = initialTimer;
                }

                return;
            }

            useSkill();
            createLoopTimer();
        });
    }

    attack(attacker) {
        if (!attacker || attacker.dead) {
            return;
        }

        if (attacker.isStunned) {
            return;
        }

        attacker.Active_Skill_First(this);
    }

    getExperienceToNextLevel(level) {
        return Math.floor(100 * Math.pow(level, 1.5));
    }

    onUnitDefeated(defeatedUnit, attacker) {
        if (
            defeatedUnit.team !== "enemy" ||
            !attacker ||
            attacker.team !== "player" ||
            (!defeatedUnit.experienceReward &&
                !defeatedUnit.goldReward &&
                defeatedUnit.dropItems.length === 0)
        ) {
            return;
        }

        const experienceReward = defeatedUnit.experienceReward;
        const goldReward = defeatedUnit.goldReward;
        const saveData = SaveManager.load();
        saveData.heroes = saveData.heroes || {};
        saveData.player = saveData.player || {};
        const inventory = new Inventory(saveData.inventory || []);

        saveData.player.gold = Number(saveData.player.gold || 0) + goldReward;
        inventory.addDrops(defeatedUnit.dropItems);
        saveData.inventory = inventory.getAllItems();

        this.heroes.forEach((hero) => {
            const heroId = String(hero.id);
            const savedHero = saveData.heroes[heroId] || {};
            const currentExperience = Number(savedHero.experience ?? hero.experience ?? 0);
            let remainingExperience = currentExperience + experienceReward;
            let level = Number(savedHero.level ?? hero.level ?? 1);

            while (remainingExperience >= this.getExperienceToNextLevel(level)) {
                const requiredExperience = this.getExperienceToNextLevel(level);

                remainingExperience -= requiredExperience;
                level += 1;
            }

            hero.experience = remainingExperience;
            hero.level = level;

            saveData.heroes[heroId] = {
                ...savedHero,
                level,
                experience: remainingExperience
            };
        });

        SaveManager.save(saveData);
        this.game.events.emit("updateCoin", saveData.player.gold);

        this.getAllUnits(this.playerGrid).forEach((hero) => {
            hero.view?.refresh();
        });
        console.log(`Vừa nhận được item:`, defeatedUnit.dropItems);
    }

    removeUnit(unit) {
        if (!unit.dead) {
            return;
        }

        // Xóa khỏi BattleGrid
        unit.ownerGrid.grid[unit.row][unit.col] = null;

        // Xóa giao diện
        unit.view.destroy();

        if (unit.skillTimers) {
            Object.values(unit.skillTimers).forEach(({ initialTimer, loopTimer }) => {
                initialTimer?.remove?.(false);
                loopTimer?.remove?.(false);
            });
        }

        if (unit.maceSecondSkillTimer) {
            unit.maceSecondSkillTimer.remove(false);
        }

        if (unit.maceSecondSkillInitialTimer) {
            unit.maceSecondSkillInitialTimer.remove(false);
        }

        if (unit.attackTimer) {
            unit.attackTimer.remove(false);
        }

        if (unit.initialAttackTimer) {
            unit.initialAttackTimer.remove(false);
        }

        if (
            unit.team === "enemy" &&
            this.getAllUnits(this.enemyGrid).length === 0
        ) {
            this.advanceWave();
        }

        if (
            unit.team === "player" &&
            !this.partyWipeHandled &&
            this.getAllUnits(this.playerGrid).length === 0
        ) {
            this.handlePartyWipe();
        }
    }

    handlePartyWipe() {
        this.partyWipeHandled = true;
        this.stopGridAutoAttack(this.enemyGrid);
        this.stopGridAutoAttack(this.playerGrid);
        SaveManager.clearDeployment(this.mapId);
        this.game.events.emit("deploymentChanged");

        if (this.scene.isActive("MenuScene")) {
            this.scene.stop("MenuScene");
        }
        if (this.scene.isActive("MapScene")) {
            this.scene.stop("MapScene");
        }
        this.scene.stop("BattleScene");
        this.scene.start("MapScene");
    }

    advanceWave() {

        if (this.isTransitioning) {
            return;
        }

        this.isTransitioning = true;

        this.time.delayedCall(300, () => {

            this.isTransitioning = false;

            // Còn wave trong stage hiện tại
            if (
                this.waveIndex + 1 <
                this.currentStage.waves.length
            ) {

                this.waveIndex += 1;

                this.spawnCurrentWave();

                this.startGridAutoAttack(
                    this.enemyGrid
                );

                return;
            }

            // Hết wave -> sang stage random mới
            this.advanceStage();

        });
    }

    advanceStage() {

        // Reset wave
        this.waveIndex = 0;

        // Random stage mới
        this.currentStage = this.getRandomStage();

        if (!this.currentStage) {
            return;
        }

        console.log(
            "Next Random Stage:",
            this.currentStage.id
        );

        // Spawn wave đầu tiên
        this.spawnCurrentWave();

        // Cho monster bắt đầu đánh
        this.startGridAutoAttack(
            this.enemyGrid
        );
    }

    handleVictory() {
        if (this.victoryShown) {
            return;
        }

        this.victoryShown = true;

        this.competeButton = this.add.image(
            this.scale.width / 2,
            this.scale.height / 2,
            "btn_compete",
        )
            .setDisplaySize(180, 70)
            .setDepth(100)
            .setInteractive({ useHandCursor: true });
    }



    findNearestTarget(grid, attacker) {
        const units = this.getAllUnits(grid);

        if (units.length === 0) {
            return null;
        }

        if (attacker.team === "enemy" && attacker.threatTable.size > 0) {
            const highestThreat = units.reduce((highest, unit) => {
                const threat = attacker.threatTable.get(unit) || 0;

                return threat > highest.threat
                    ? { unit, threat }
                    : highest;
            }, { unit: null, threat: 0 });

            if (highestThreat.unit) {
                return highestThreat.unit;
            }
        }

        // Chọn tuyến đầu trước: hàng cuối của enemyGrid gần hero nhất,
        // hàng đầu của playerGrid gần quái nhất.
        const frontlineRow = grid === this.enemyGrid
            ? Math.max(...units.map((unit) => unit.row))
            : Math.min(...units.map((unit) => unit.row));

        const frontlineUnits = units.filter(
            (unit) => unit.row === frontlineRow
        );

        return frontlineUnits.reduce((nearest, unit) => {
            const distance = Math.abs(unit.row - attacker.row) + Math.abs(unit.col - attacker.col);
            const nearestDistance = Math.abs(nearest.row - attacker.row) + Math.abs(nearest.col - attacker.col);

            return distance < nearestDistance ? unit : nearest;
        });
    }

    startCountdown(onComplete) {
        const countKeys = ["text-3", "text-2", "text-1"];
        const centerX = this.scale.width / 2;
        const centerY = this.scale.height / 2;

        let index = 0;

        const showNextNumber = () => {
            if (index >= countKeys.length) {
                if (onComplete) onComplete();
                return;
            }

            const key = countKeys[index];
            index++;

            // Tạo hình ảnh số đếm ở giữa màn hình
            const numberImg = this.add.image(centerX, centerY, key);
            numberImg.setDepth(100);
            numberImg.setScale(0.5);
            numberImg.setAlpha(0);

            // Tween phóng to và mờ dần trong 900ms
            this.tweens.add({
                targets: numberImg,
                scale: 1.2,
                alpha: 1,
                duration: 250,
                ease: "Back.easeOut",
                onComplete: () => {
                    this.tweens.add({
                        targets: numberImg,
                        scale: 1.5,
                        alpha: 0,
                        duration: 550,
                        delay: 150,
                        ease: "Power2",
                        onComplete: () => {
                            numberImg.destroy();
                            showNextNumber();
                        },
                    });
                },
            });
        };

        showNextNumber();
    }

    getRandomStage() {

        if (!this.stages || this.stages.length === 0) {
            return null;
        }

        if (this.stageQueue.length === 0) {
            this.stageQueue = [...this.stages];

            for (let index = this.stageQueue.length - 1; index > 0; index--) {
                const randomIndex = Phaser.Math.Between(0, index);
                [this.stageQueue[index], this.stageQueue[randomIndex]] = [
                    this.stageQueue[randomIndex],
                    this.stageQueue[index],
                ];
            }

            if (
                this.stageQueue.length > 1 &&
                this.stageQueue[0] === this.lastStage
            ) {
                const swapIndex = Phaser.Math.Between(1, this.stageQueue.length - 1);
                [this.stageQueue[0], this.stageQueue[swapIndex]] = [
                    this.stageQueue[swapIndex],
                    this.stageQueue[0],
                ];
            }
        }

        this.lastStage = this.stageQueue.shift();
        return this.lastStage;
    }

    /**
     * Lấy key asset background tương ứng với mapId
     */
    getMapBackgroundKey(mapId) {
        const normalizedId = String(mapId || "").toLowerCase();
        return MAP_BACKGROUNDS[normalizedId] || MAP_BACKGROUNDS.default;
    }

    /**
     * Tạo hình nền trận đấu phù hợp theo mapId
     */
    createBackground() {
        const bgKey = this.getMapBackgroundKey(this.mapId);
        // Kiểm tra xem texture đã được load vào Phaser chưa, nếu chưa thì fallback
        const finalKey = this.textures.exists(bgKey) ? bgKey : MAP_BACKGROUNDS.default;

        const background = this.add.image(
            this.scale.width / 2,
            this.scale.height / 2,
            finalKey
        );

        // Co dãn vừa vặn màn hình hiển thị
        background.setDisplaySize(this.scale.width, this.scale.height);
        background.setDepth(-100);

        return background;
    }

    createBackButton() {
        // Sử dụng trực tiếp this.add thay vì this.scene.add
        const backBtn = this.add.container(45, 70);

        // Nền nút hình tròn
        const btnBg = this.add.circle(0, 0, 24, 0x1b2838, 0.9)
            .setStrokeStyle(2, 0x8aa4bf, 1)
            .setInteractive({ useHandCursor: true });

        // Biểu tượng quay lại (truy cập texture manager qua this.textures)
        const backIcon = this.textures.exists("back")
            ? this.add.image(0, 0, "back").setDisplaySize(28, 28)
            : this.add.text(0, 0, "‹", {
                fontSize: "34px",
                color: "#ffffff",
                fontStyle: "bold"
            }).setOrigin(0.5, 0.55);

        btnBg.on("pointerover", () => {
            btnBg.setFillStyle(0x2a3e57);
            btnBg.setStrokeStyle(2, 0xffffff, 1);
        });

        btnBg.on("pointerout", () => {
            btnBg.setFillStyle(0x1b2838);
            btnBg.setStrokeStyle(2, 0x8aa4bf, 1);
        });

        btnBg.on("pointerup", (pointer) => {
            if (pointer && pointer.event) {
                pointer.event.stopPropagation();
            }
            // Keep BattleScene running behind the main menu for AFK combat.
            if (!this.scene.isActive("MenuScene")) {
                this.scene.launch("MenuScene");
            } else {
                this.scene.bringToTop("MenuScene");
            }
        });

        backBtn.add([btnBg, backIcon]);
        backBtn.setDepth(100);

        const exitMapBtn = this.add.container(45, 118);
        const exitMapBtnBg = this.add.circle(0, 0, 24, 0x1b2838, 0.9)
            .setStrokeStyle(2, 0x8aa4bf, 1)
            .setInteractive({ useHandCursor: true });
        const exitMapIcon = this.add.text(0, 0, "X", {
            fontSize: "18px",
            color: "#ffffff",
            fontStyle: "bold"
        }).setOrigin(0.5);

        exitMapBtnBg.on("pointerover", () => {
            exitMapBtnBg.setFillStyle(0x45272b);
            exitMapBtnBg.setStrokeStyle(2, 0xd59696, 1);
        });

        exitMapBtnBg.on("pointerout", () => {
            exitMapBtnBg.setFillStyle(0x1b2838);
            exitMapBtnBg.setStrokeStyle(2, 0x8aa4bf, 1);
        });

        exitMapBtnBg.on("pointerup", (pointer) => {
            if (pointer && pointer.event) {
                pointer.event.stopPropagation();
            }
            this.exitMap();
        });

        exitMapBtn.add([exitMapBtnBg, exitMapIcon]);
        exitMapBtn.setDepth(100);

        // Nếu có container quản lý chung thì thêm vào, tránh lỗi nếu chưa khởi tạo
        if (this.container) {
            this.container.add(backBtn);
            this.container.add(exitMapBtn);
        }
    }


}
