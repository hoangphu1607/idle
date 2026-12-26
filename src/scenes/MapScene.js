import Phaser from "phaser";
import BaseScene from "./base/BaseScene";
import MapCard from "../objects/MapCard";
import HeroSelectPopup from "../ui/HeroSelectPopup";
import SaveManager from "../managers/SaveManager";

export default class MapScene extends BaseScene {

    constructor() {
        super("MapScene");
        this.fightingBadges = [];
        this.mapCardsMeta = [];
    }

    create() {
        const width = this.scale.width;
        const height = this.scale.height;
        this.scene.bringToTop("MapScene");

        // Background tạm
        this.add.image(0, 0, "bg")
            .setOrigin(0)
            .setDisplaySize(width, height);

        this.add.text(
            width / 2,
            100,
            "MAP SELECT",
            {
                fontSize: "42px",
                color: "#ffffff"
            }
        ).setOrigin(0.5);

        // Bottom Menu
        this.createBackground();
        this.createBottomNavigation("battle");

        const maps = [
            {
                id: "jungle",
                icon: "map-forest",
                title: "Jungle",
                tier: "Tier 1 - 3",
                bg: "map-forest",
                content: "open world"
            },
            {
                id: "swamp",
                icon: "map-swamp",
                title: "Swamp",
                tier: "Tier 2 - 5",
                bg: "map-swamp",
                content: "open world"
            },
            {
                id: "desert",
                icon: "map-desert",
                title: "Desert",
                tier: "Tier 3 - 6",
                bg: "map-desert",
                content: "open world"
            },
            {
                id: "plateau",
                icon: "map-plateau",
                title: "Plateau",
                tier: "Tier 5 - 8",
                bg: "map-plateau",
                content: "open world"
            },
            {
                id: "snow",
                icon: "map-snow",
                title: "Snow",
                tier: "Tier 5 - 8",
                bg: "map-snow",
                content: "open world"
            }
        ];

        this.heroSelectPopup = new HeroSelectPopup(this);
        this.mapCardsMeta = [];
        this.mapDifficulties = {};

        maps.forEach((map, index) => {
            this.mapDifficulties[map.id] = "easy";
            const cardX = 40;
            const cardY = 200 + index * 165;
            const cardWidth = this.scale.width - 80;
            const cardHeight = 150;

            new MapCard(this, {
                x: cardX,
                y: cardY,
                width: cardWidth,
                height: cardHeight,
                icon: map.icon,
                title: map.title,
                subtitle: map.tier,
                bg: map.bg,
                difficulty: "easy",
                onDifficultyChange: (difficulty) => {
                    this.mapDifficulties[map.id] = difficulty;
                },
                onClick: () => {
                    const deployment = SaveManager.getDeployment(map.id);
                    if (deployment?.heroes?.length) {
                        const activeBattle = this.scene.get("BattleScene");
                        if (
                            this.scene.isActive("BattleScene") &&
                            activeBattle?.mapId === map.id
                        ) {
                            this.scene.bringToTop("BattleScene");
                        } else if (this.scene.isSleeping("BattleScene")) {
                            this.scene.wake("BattleScene", {
                                ...deployment,
                                resume: true
                            });
                        } else {
                            this.scene.start("BattleScene", {
                                ...deployment,
                                resume: true
                            });
                        }
                        return;
                    }

                    this.heroSelectPopup.show(
                        map.content,
                        map.id,
                        map.title,
                        this.mapDifficulties[map.id]
                    );
                }
            });

            // Lưu vị trí từng card để gắn danh sách nhân vật đang đánh
            this.mapCardsMeta.push({
                id: map.id,
                x: cardX,
                y: cardY,
                width: cardWidth,
                height: cardHeight
            });
        });

        this.createBackButton();

        // Hiển thị nhân vật đang chiến đấu ở góc dưới bên trái của từng map
        this.renderFightingBadges();

        // Tự động cập nhật lại khi quay lại MapScene bằng wake / resume
        this.events.on("wake", this.renderFightingBadges, this);
        this.events.on("resume", this.renderFightingBadges, this);
        this.game.events.on("deploymentChanged", this.renderFightingBadges, this);
        this.events.once("shutdown", () => {
            this.events.off("wake", this.renderFightingBadges, this);
            this.events.off("resume", this.renderFightingBadges, this);
            this.game.events.off("deploymentChanged", this.renderFightingBadges, this);
            this.clearFightingBadges();
        });
    }

    clearFightingBadges() {
        this.fightingBadges.forEach((badge) => badge.destroy());
        this.fightingBadges = [];
    }

    renderFightingBadges() {
        this.clearFightingBadges();

        const saveData = SaveManager.load();
        const deployments = saveData.idleDeployments || {};

        this.mapCardsMeta.forEach((card) => {
            const deployment = deployments[card.id];
            if (
                !deployment ||
                deployment.active !== true ||
                (deployment.mapId && deployment.mapId !== card.id) ||
                !Array.isArray(deployment.heroes) ||
                deployment.heroes.length === 0
            ) {
                return;
            }

            // Lọc trùng nhân vật trong map này
            const heroesMap = new Map();
            deployment.heroes.forEach((hero) => {
                if (!hero || hero.id === undefined || hero.id === null) return;
                heroesMap.set(String(hero.id), {
                    name: hero.name || `Hero ${hero.id}`,
                    avatar: hero.avatar
                });
            });

            const heroesList = [...heroesMap.values()];
            if (heroesList.length === 0) return;

            const slotSize = 34;
            const slotGap = 6;
            const padX = 8;
            const padY = 6;
            const badgeWidth = padX * 2 + heroesList.length * slotSize + (heroesList.length - 1) * slotGap;
            const badgeHeight = slotSize + padY * 2;

            // Góc dưới bên trái của MapCard
            const badgeX = card.x + 12;
            const badgeY = card.y + card.height - badgeHeight - 10;

            const container = this.add.container(badgeX, badgeY).setDepth(50);

            const bg = this.add.rectangle(
                0,
                0,
                badgeWidth,
                badgeHeight,
                0x101820,
                0.88
            ).setOrigin(0).setStrokeStyle(1.5, 0xf5d98b, 1);

            container.add(bg);

            heroesList.forEach((hero, idx) => {
                const hx = padX + slotSize / 2 + idx * (slotSize + slotGap);
                const hy = badgeHeight / 2;

                if (hero.avatar && this.textures.exists(hero.avatar)) {
                    container.add(this.add.image(hx, hy, hero.avatar).setDisplaySize(slotSize, slotSize));
                } else {
                    const circle = this.add.circle(hx, hy, slotSize / 2, 0x2a3e57, 1)
                        .setStrokeStyle(1, 0x8aa4bf, 1);
                    const letter = this.add.text(hx, hy, hero.name.slice(0, 1).toUpperCase(), {
                        fontSize: "14px",
                        color: "#ffffff",
                        fontStyle: "bold"
                    }).setOrigin(0.5);
                    container.add([circle, letter]);
                }
            });

            this.fightingBadges.push(container);
        });
    }

    createBackButton() {
        const backBtn = this.add.container(45, 70);

        const btnBg = this.add.circle(0, 0, 24, 0x1b2838, 0.9)
            .setStrokeStyle(2, 0x8aa4bf, 1)
            .setInteractive({ useHandCursor: true });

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
            this.scene.start("MenuScene");
        });

        backBtn.add([btnBg, backIcon]);
        backBtn.setDepth(100);

        if (this.container) {
            this.container.add(backBtn);
        }
    }
}