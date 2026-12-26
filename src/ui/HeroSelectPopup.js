import HeroSelectCard from "../objects/HeroSelectCard";
import { HEROES } from "../assets/data/heroes";
import SaveManager from "../managers/SaveManager";
import Phaser from "phaser";

export default class HeroSelectPopup {

    constructor(scene) {

        this.scene = scene;

        this.selectedHeroes = [];
        this.maxSelect = 8;
        this.minSelect = 1;
        this.cards = [];
        this.difficulty = "normal";
        this.difficultyButtons = {};
        this.teamPositions = new Map();

        this.container = scene.add.container(0, 0);

        this.container.setDepth(9);
        this.container.setVisible(false);

        this.create();

    }

    create() {
        this.panelWidth = 560;
        this.panelHeight = 820;

        const overlay = this.scene.add.rectangle(
            0,
            0,
            this.scene.scale.width,
            this.scene.scale.height,
            0x000000,
            0.6
        ).setOrigin(0);
        // Chặn click xuyên xuống MapCard / ContentCard / BottomNavigation
        overlay.setInteractive();

        const panel = this.scene.add.rectangle(
            this.scene.scale.width / 2,
            this.scene.scale.height / 2,
            this.panelWidth,
            this.panelHeight,
            0xffffff
        );
        // Click vào khoảng trắng của panel cũng không làm gì cả
        panel.setInteractive();

        const title = this.scene.add.text(
            this.scene.scale.width / 2,
            250,
            "SELECT HEROES",
            {
                fontSize: "26px",
                color: "#000",
                fontStyle: "bold"
            }
        ).setOrigin(0.5);
        // Nút X đóng popup
        const closeButton = this.scene.add.text(
            this.scene.scale.width / 2 + this.panelWidth / 2 - 20,
            this.scene.scale.height / 2 - this.panelHeight / 2 + 20,
            "×",
            {
                fontSize: "30px",
                color: "#000000",
                fontStyle: "bold",
                padding: { x: 8, y: 4 } // mở rộng vùng bấm cho dễ trúng
            }
        ).setOrigin(0.5);

        closeButton.setInteractive({ useHandCursor: true });

        closeButton.on("pointerover", () => {
            closeButton.setColor("#ff0000");
        });

        closeButton.on("pointerout", () => {
            closeButton.setColor("#000000");
        });

        closeButton.on("pointerup", () => {
            this.hide();
        });

        this.container.add([
            overlay,
            panel,
            title,
            closeButton
        ]);
        this.txtCount = this.scene.add.text(
            this.scene.scale.width / 2 + this.panelWidth / 2 - 22,
            315,
            "0 / 1",
            {
                fontSize: "20px",
                color: "#ff6600",
                fontStyle: "bold"
            }
        ).setOrigin(1, 0);

        this.container.add(this.txtCount);
        this.createDifficultySelector();
        this.createDropZone();
        this.createHeroGrid();

        // Confirm Button
        this.btnConfirm = this.scene.add.image(
            this.scene.scale.width / 2,
            1040,
            "btnUI"
        )
            .setInteractive({ useHandCursor: true });
        this.btnConfirm.setScale(0.45);

        this.defaultScale = 0.45;


        // Text
        this.btnConfirmText = this.scene.add.text(
            this.btnConfirm.x,
            this.btnConfirm.y,
            "START",
            {
                fontSize: "24px",
                color: "#ffffff",
                fontStyle: "bold"
            }
        ).setOrigin(0.5);

        this.container.add([
            this.btnConfirm,
            this.btnConfirmText
        ]);

        this.btnConfirm.on("pointerover", () => {

            this.btnConfirm.setScale(this.defaultScale * 1.05);

        });

        this.btnConfirm.on("pointerout", () => {

            this.btnConfirm.setScale(this.defaultScale);

        });

        this.btnConfirm.on("pointerdown", () => {

            this.btnConfirm.setScale(this.defaultScale * 0.95);

        });

        this.btnConfirm.on("pointerup", () => {

            this.btnConfirm.setScale(this.defaultScale * 1.05);

            if (this.selectedHeroes.length < this.minSelect) {

                //console.log(`Cần chọn ít nhất ${this.minSelect} Hero`);

                return;
            }

            //console.log(this.selectedHeroes);

            const positionedHeroes = this.selectedHeroes.map((hero) => {
                const position = this.teamPositions.get(String(hero.id));
                return position
                    ? { ...hero, teamPosition: { ...position } }
                    : { ...hero };
            });

            this.hide();
            this.scene.scene.start("BattleScene", {
                heroes: positionedHeroes,
                content: this.content,
                mapId: this.mapId,
                mapName: this.mapName,
                difficulty: this.difficulty,
            });
        });

    }

    createDifficultySelector() {
        const difficulties = ["easy", "normal", "hard", "hell"];
        const labels = {
            easy: "Easy",
            normal: "Normal",
            hard: "Hard",
            hell: "Hell",
        };
        const centerX = this.scene.scale.width / 2;

        difficulties.forEach((difficulty, index) => {
            const x = centerX - 144 + index * 96;
            const background = this.scene.add.rectangle(x, 300, 84, 34, 0x434d60, 1)
                .setStrokeStyle(1, 0xe5c07b, 0.9)
                .setInteractive({ useHandCursor: true });
            const label = this.scene.add.text(x, 300, labels[difficulty], {
                fontSize: "13px",
                color: "#ffffff",
                fontStyle: "bold",
            }).setOrigin(0.5);

            background.on("pointerup", () => {
                this.difficulty = difficulty;
                this.updateDifficultySelector();
            });

            this.difficultyButtons[difficulty] = { background, label };
            this.container.add([background, label]);
        });

        this.updateDifficultySelector();
    }

    updateDifficultySelector() {
        Object.entries(this.difficultyButtons).forEach(([difficulty, button]) => {
            const selected = difficulty === this.difficulty;
            button.background.setFillStyle(selected ? 0x3366cc : 0x434d60);
            button.label.setColor(selected ? "#ffffff" : "#c8d0d8");
        });
    }

    createDropZone() {
        const centerX = this.scene.scale.width / 2;
        const gridWidth = 9 * 60;
        const gridHeight = 5 * 60 + 4 * 10;
        const gridLeft = centerX - gridWidth / 2;
        const gridTop = 340;

        this.teamGrid = {
            rows: 5,
            cols: 9,
            cellSize: 60,
            rowGap: 10,
            left: gridLeft,
            top: gridTop
        };

        this.dropZone = this.scene.add.rectangle(
            centerX,
            gridTop + gridHeight / 2,
            gridWidth,
            gridHeight,
            0xf2f2f2,
            0.95
        ).setOrigin(0.5).setStrokeStyle(3, 0x777777);

        this.teamGridCells = [];
        for (let row = 0; row < 5; row++) {
            this.teamGridCells[row] = [];
            for (let col = 0; col < 9; col++) {
                const cell = this.scene.add.rectangle(
                    gridLeft + col * 60,
                    gridTop + row * 70,
                    60,
                    60,
                    0xffffff,
                    0.35
                ).setOrigin(0).setStrokeStyle(1, 0x9aa3ad, 0.8);
                this.teamGridCells[row][col] = cell;
                this.container.add(cell);
            }
        }

        this.dropZoneLabel = this.scene.add.text(
            centerX,
            gridTop - 24,
            "TEAM GRID",
            {
                fontSize: "18px",
                color: "#777777",
                fontStyle: "bold"
            }
        ).setOrigin(0.5);

        this.heroListLabel = this.scene.add.text(
            centerX,
            695,
            "AVAILABLE HEROES",
            {
                fontSize: "18px",
                color: "#444444",
                fontStyle: "bold"
            }
        ).setOrigin(0.5);

        this.container.add([
            this.dropZone,
            ...this.teamGridCells.flat(),
            this.dropZoneLabel,
            this.heroListLabel
        ]);

        this.scene.input.on("dragstart", (pointer, gameObject) => {
            if (!this.container.visible) return;
            const card = gameObject.getData("heroSelectCard");
            if (!card) return;

            card.dragging = true;
            // Đưa card đang kéo lên trên cùng trong container
            this.container.bringToTop(card.container);
            card.dragStartPosition = {
                x: card.container.x,
                y: card.container.y
            };
            // Tính độ lệch giữa tâm container và vị trí con trỏ chuột khi bắt đầu kéo
            card.dragOffset = {
                x: card.container.x - pointer.worldX,
                y: card.container.y - pointer.worldY
            };
        });

        this.scene.input.on("drag", (pointer, gameObject) => {
            if (!this.container.visible) return;
            const card = gameObject.getData("heroSelectCard");
            if (!card || !card.dragOffset) return;
            // Cập nhật vị trí container theo con trỏ chuột cộng với độ lệch ban đầu
            card.container.setPosition(
                pointer.worldX + card.dragOffset.x,
                pointer.worldY + card.dragOffset.y
            );
        });

        this.scene.input.on("dragend", (pointer, gameObject) => {
            if (!this.container.visible) return;
            const card = gameObject.getData("heroSelectCard");
            if (!card) return;

            card.dragOffset = null;
            this.scene.time.delayedCall(0, () => {
                card.dragging = false;
            });
            const bounds = this.dropZone.getBounds();
            if (
                pointer.worldX >= bounds.left &&
                pointer.worldX <= bounds.right &&
                pointer.worldY >= bounds.top &&
                pointer.worldY <= bounds.bottom
            ) {
                if (!card.selected) {
                    this.toggleHero(card.hero, card);
                } else {
                    this.arrangeSelectedHeroes();
                }

                const slot = this.getGridSlotAt(pointer.worldX, pointer.worldY);
                if (slot && card.selected) {
                    this.moveHeroToSlot(card.hero, slot.row, slot.col);
                }
            } else if (card.selected) {
                this.toggleHero(card.hero, card);
            } else {
                card.container.setPosition(
                    card.originalPosition.x,
                    card.originalPosition.y
                );
                card.container.setScale(1);
            }
        });

        this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.scene.input.off("dragstart");
            this.scene.input.off("drag");
            this.scene.input.off("dragend");
        });
    }

    createHeroGrid() {

        const columns = 5;
        const cardWidth = 90;
        const cardHeight = 100;

        const panelLeft = (this.scene.scale.width - this.panelWidth) / 2;

        const startY = 720;

        // Khoảng cách giữa các card
        const gapX =
            (this.panelWidth - columns * cardWidth) / (columns + 1);

        const deployedHeroIds = SaveManager.getActiveDeployedHeroIds();
        const heroes = SaveManager.loadHeroes(HEROES)
            .filter((hero) => hero.unlocked)
            .filter((hero) => !deployedHeroIds.has(String(hero.id)));

        heroes.forEach((hero, index) => {

            const col = index % columns;
            const row = Math.floor(index / columns);

            const x =
                panelLeft +
                gapX +
                col * (cardWidth + gapX);

            const y =
                startY +
                row * (cardHeight + 15);

            const card = new HeroSelectCard(
                this.scene,
                hero,
                x,
                y
            );
            card.originalPosition = { x, y };
            card.container.setScale(1);
            card.background.setInteractive({ useHandCursor: true, draggable: true });
            card.background.setData("heroSelectCard", card);
            this.scene.input.setDraggable(card.background);

            card.setOnClick((hero) => {

                if (card.dragging) return;
                this.toggleHero(hero, card);

            });

            this.cards.push(card);

            this.container.add(card.container);

        });

    }

    refreshHeroGrid() {
        this.cards.forEach((card) => card.container.destroy(true));
        this.cards = [];
        this.createHeroGrid();
    }

    toggleHero(hero, card) {

        if (card.selected) {

            card.setSelected(false);

            this.selectedHeroes =
                this.selectedHeroes.filter(
                    h => h.id !== hero.id
                );
            this.teamPositions.delete(String(hero.id));
            card.container.setPosition(
                card.originalPosition.x,
                card.originalPosition.y
            );

        } else {

            if (this.selectedHeroes.length >= this.maxSelect) {

                card.container.setPosition(
                    card.originalPosition.x,
                    card.originalPosition.y
                );
                card.container.setScale(1);
                return;

            }

            card.setSelected(true);

            this.selectedHeroes.push(hero);
            this.assignNextGridSlot(hero);

        }

        this.updateCounter();
        this.arrangeSelectedHeroes();

    }

    arrangeSelectedHeroes() {
        this.selectedHeroes.forEach((hero, index) => {
            const card = this.cards.find(item => item.hero.id === hero.id);
            if (!card) return;

            let position = this.teamPositions.get(String(hero.id));
            if (!position) {
                position = this.getFirstEmptyGridSlot();
                if (position) {
                    this.teamPositions.set(String(hero.id), position);
                }
            }
            if (!position) return;

            card.container.setPosition(
                this.teamGrid.left + position.col * this.teamGrid.cellSize,
                this.teamGrid.top + position.row * (this.teamGrid.cellSize + this.teamGrid.rowGap)
            );
            card.container.setScale(0.65);
        });
    }

    assignNextGridSlot(hero) {
        if (this.teamPositions.has(String(hero.id))) return;
        const position = this.getFirstEmptyGridSlot();
        if (position) {
            this.teamPositions.set(String(hero.id), position);
        }
    }

    getFirstEmptyGridSlot() {
        const occupied = new Set(
            [...this.teamPositions.values()].map(position =>
                `${position.row}:${position.col}`
            )
        );

        for (let row = 0; row < this.teamGrid.rows; row++) {
            for (let col = 0; col < this.teamGrid.cols; col++) {
                if (!occupied.has(`${row}:${col}`)) {
                    return { row, col };
                }
            }
        }
        return null;
    }

    getGridSlotAt(pointerX, pointerY) {
        if (
            pointerX < this.teamGrid.left ||
            pointerX >= this.teamGrid.left + this.teamGrid.cols * this.teamGrid.cellSize ||
            pointerY < this.teamGrid.top ||
            pointerY >= this.teamGrid.top + this.teamGrid.rows * (this.teamGrid.cellSize + this.teamGrid.rowGap)
        ) {
            return null;
        }

        const col = Math.floor((pointerX - this.teamGrid.left) / this.teamGrid.cellSize);
        const row = Math.floor((pointerY - this.teamGrid.top) / (this.teamGrid.cellSize + this.teamGrid.rowGap));
        if (row >= this.teamGrid.rows) return null;
        return { row, col };
    }

    moveHeroToSlot(hero, row, col) {
        const targetHeroId = [...this.teamPositions.entries()].find(([, position]) =>
            position.row === row && position.col === col
        )?.[0];

        const sourcePosition = this.teamPositions.get(String(hero.id));
        if (targetHeroId && targetHeroId !== String(hero.id)) {
            if (sourcePosition) {
                this.teamPositions.set(targetHeroId, sourcePosition);
            } else {
                this.teamPositions.delete(targetHeroId);
            }
        }

        this.teamPositions.set(String(hero.id), { row, col });
        this.arrangeSelectedHeroes();
    }

    show(content, mapId = "jungle", mapName = "Jungle", difficulty = "normal") {

        this.content = content || {};
        this.mapId = mapId;
        this.mapName = mapName;
        this.refreshHeroGrid();
        const allowedDifficulties = ["easy", "normal", "hard", "hell"];
        this.difficulty = allowedDifficulties.includes(String(difficulty).toLowerCase())
            ? String(difficulty).toLowerCase()
            : "normal";
        this.updateDifficultySelector();

        switch (this.content) {

            case "open world":
                this.minSelect = 1;
                this.maxSelect = 7;
                break;

            default:
                this.minSelect = 1;
                this.maxSelect = 1;
                break;

        }

        this.selectedHeroes = [];
        this.teamPositions.clear();

        this.cards.forEach(card => {

            card.setSelected(false);
            card.container.setScale(1);
            card.container.setPosition(
                card.originalPosition.x,
                card.originalPosition.y
            );

        });

        this.updateCounter();

        this.container.setVisible(true);

    }

    updateCounter() {

        this.txtCount.setText(
            `${this.selectedHeroes.length} / ${this.maxSelect}`
        );

    }
    hide() {

        this.container.setVisible(false);

    }



}