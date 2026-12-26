import BattleCell from "./BattleCell.js";
import Phaser from "phaser";
import Hero from "./Hero.js";
import Monster from "./Monster.js";
import UnitView from "./UnitView.js";
import { MONSTERS } from "../assets/data/monsters.js";
const MOB_TIERS_BY_DIFFICULTY = {
    easy: [1, 2],
    normal: [3, 4],
    hard: [5, 6],
    hell: [7, 8],
};

export default class BattleGrid {
    constructor(scene, x, y, cellSize = 30, rows = 5, cols = 9, rowGap = 10) {
        this.scene = scene;

        this.rows = rows;
        this.cols = cols;

        this.cellSize = cellSize;
        this.rowGap = rowGap;

        this.cells = [];

        this.container = scene.add.container(x, y);

        this.create();
        this.grid = [];

        for (let row = 0; row < this.rows; row++) {
            this.grid[row] = [];

            for (let col = 0; col < this.cols; col++) {
                this.grid[row][col] = null;
            }
        }
    }

    create() {
        for (let row = 0; row < this.rows; row++) {
            this.cells[row] = [];

            for (let col = 0; col < this.cols; col++) {
                const cell = new BattleCell(
                    this.scene,
                    col * this.cellSize,
                    row * (this.cellSize + this.rowGap),
                    this.cellSize,
                );

                this.container.add(cell.rect);

                this.cells[row][col] = cell;
            }
        }
    }

    getRandomCell(rows) {
        const empty = [];

        rows.forEach((row) => {
            for (let col = 0; col < this.cols; col++) {
                if (this.grid[row][col] == null) {
                    empty.push({
                        row,
                        col,
                    });
                }
            }
        });

        if (empty.length == 0) {
            return null;
        }

        return Phaser.Utils.Array.GetRandom(empty);
    }

    spawnHeroes(heroes) {
        heroes.forEach((heroData) => {
            let pos;

            if (
                heroData.teamPosition &&
                Number.isInteger(heroData.teamPosition.row) &&
                Number.isInteger(heroData.teamPosition.col) &&
                heroData.teamPosition.row >= 0 &&
                heroData.teamPosition.row < this.rows &&
                heroData.teamPosition.col >= 0 &&
                heroData.teamPosition.col < this.cols
            ) {
                pos = {
                    row: heroData.teamPosition.row,
                    col: heroData.teamPosition.col
                };
            }
            // Mace đứng hàng 3, cột 5
            else if (heroData.role === "tank") {
                pos = {
                    row: 1,
                    col: 4
                };
            }

            // Mage đứng hàng 4, cột 5
            else if (heroData.role === "dps") {
                pos = {
                    row: 2,
                    col: 4
                };
            }
            else if (heroData.role === "healer") {
                pos = {
                    row: 3,
                    col: 4
                };
            }

            // Các Hero khác vẫn spawn ngẫu nhiên theo Role
            else {
                const rows = this.getRowsByRole(heroData.role);
                pos = this.getRandomCell(rows);
            }

            if (!pos) return;

            // Kiểm tra ô đã có Hero chưa
            if (this.grid[pos.row][pos.col]) {
                console.warn(`Ô [${pos.row}, ${pos.col}] đã có Hero!`);
                return;
            }

            // Tạo Hero object
            const hero = new Hero(this.scene, heroData);

            hero.setPosition(pos.row, pos.col);
            hero.ownerGrid = this;

            this.grid[pos.row][pos.col] = hero;

            this.createUnit(hero);
        });
    }

    createHero(hero, row, col) {
        const x = col * this.cellSize + this.cellSize / 2;

        const y = row * (this.cellSize + this.rowGap) + this.cellSize / 2;

        const img = this.scene.add.image(x, y, hero.avatar);

        img.setDisplaySize(48, 48);

        this.container.add(img);
    }

    spawnMonsters(wave) {
        const formations = wave.monsters.map((spawnData) => {
            if (spawnData.formation) {
                return spawnData;
            }

            const formation = Array.from(
                { length: spawnData.count || 0 },
                () => [1],
            );

            return { ...spawnData, formation };
        });

        const totalHeight = formations.reduce(
            (height, spawnData) => height + spawnData.formation.length,
            0,
        );

        if (totalHeight > this.rows) {
            console.warn("Monster formations exceed the available grid height");
            return;
        }

        let row = Math.floor((this.rows - totalHeight) / 2);

        formations.forEach((spawnData) => {
            this.spawnFormation(spawnData, row);
            row += spawnData.formation.length;
        });
    }

    spawnFormation(spawnData, fixedRow = null) {
        const formation = spawnData.formation;
        const position = this.getRandomFormationPosition(formation, fixedRow);

        if (!position) {
            console.warn("No empty space available for monster formation");
            return;
        }

        formation.forEach((formationRow, formationRowIndex) => {
            formationRow.forEach((cell, formationColIndex) => {
                if (cell === null || cell === undefined || cell === 0 || cell === false) {
                    return;
                }

                const monsterId = typeof cell === "string" ? cell : spawnData.id;
                const monsterData = MONSTERS.find(
                    (monster) => monster.id === monsterId,
                );

                if (!monsterData) {
                    console.warn(`Monster not found: ${monsterId}`);
                    return;
                }

                const row = position.row + formationRowIndex;
                const col = position.col + formationColIndex;
                const difficulty = String(this.scene.difficulty || "normal").toLowerCase();
                const allowedTiers = MOB_TIERS_BY_DIFFICULTY[difficulty]
                    || MOB_TIERS_BY_DIFFICULTY.normal;
                const randomTier = Phaser.Utils.Array.GetRandom(allowedTiers);
                const monster = new Monster(this.scene, {
                    ...monsterData,
                    tier: randomTier,
                });

                monster.setPosition(row, col);
                monster.ownerGrid = this;
                this.grid[row][col] = monster;
                this.createUnit(monster);
            });
        });
    }

    getRandomFormationPosition(formation, fixedRow = null) {
        const height = formation.length;
        const width = Math.max(...formation.map((row) => row.length));
        const positions = [];
        const firstRow = fixedRow ?? 0;
        const lastRow = fixedRow ?? this.rows - height;

        for (let row = firstRow; row <= lastRow; row++) {
            for (let col = 0; col <= this.cols - width; col++) {
                const isEmpty = formation.every((formationRow, rowIndex) =>
                    formationRow.every((cell, colIndex) => {
                        if (cell === null || cell === undefined || cell === 0 || cell === false) {
                            return true;
                        }

                        return this.grid[row + rowIndex][col + colIndex] === null;
                    }),
                );

                if (isEmpty) {
                    positions.push({ row, col });
                }
            }
        }

        return positions.length > 0
            ? Phaser.Utils.Array.GetRandom(positions)
            : null;
    }

    createMonster(monster, row, col) {
        const x = col * this.cellSize + this.cellSize / 2;

        const y = row * (this.cellSize + this.rowGap) + this.cellSize / 2;

        const img = this.scene.add.image(x, y, monster.avatar);

        img.setDisplaySize(this.cellSize - 8, this.cellSize - 8);

        this.container.add(img);
    }

    createUnit(unit) {
        const x = unit.col * this.cellSize + this.cellSize / 2;

        const y = unit.row * (this.cellSize + this.rowGap) + this.cellSize / 2;

        unit.view = new UnitView(this.scene, unit, x, y, this.cellSize);

        this.container.add(unit.view.container);
    }

    getHeight() {
        return this.rows * this.cellSize + Math.max(0, this.rows - 1) * this.rowGap;
    }

    getRowsByRole(role) {
        const lastRow = Math.max(0, this.rows - 1);
        const secondLastRow = Math.max(0, this.rows - 2);

        switch (role) {
            case "tank":
                return [0, 1];

            case "dps":
                return [secondLastRow, lastRow];

            default:
                return Array.from({ length: this.rows }, (_, index) => index);
        }
    }

    updateHpBar() {
        if (!this.hpBar) return;

        const percent = this.hp / this.maxHp;

        this.hpBar.width = this.scene.playerGrid.cellSize * percent;
    }

    // takeDamage(value) {
    //     this.hp -= value;

    //     if (this.hp < 0) this.hp = 0;

    //     if (this.view) {
    //         this.view.refresh();
    //     }
    // }
}
