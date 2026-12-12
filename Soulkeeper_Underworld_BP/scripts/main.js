import { world, system, EntityTypes, ItemStack, EnchantmentTypes, EntityComponentTypes } from "@minecraft/server";

// Tracks players allowed into the Underworld by /soulkeeper <name> true|false
const allowed = new Set();
let castleBuilt = false;

function key(name) {
  return name.toLowerCase();
}

function isAllowed(player) {
  return allowed.has(key(player.name));
}

// Build the Soulkeeper Castle near the Underworld spawn point (overworld-style coords 0, y, 0).
function buildCastle(origin) {
  const dim = world.getDimension("soulkeeper:underworld");
  const ox = origin.x;
  const oz = origin.z;
  const oy = 64;
  const obsidian = "minecraft:obsidian";
  const stone = "minecraft:polished_blackstone";
  const brick = "minecraft:polished_blackstone_bricks";
  const glow = "minecraft:shroomlight";

  // Platform floor 21x21
  for (let x = -10; x <= 10; x++) {
    for (let z = -10; z <= 10; z++) {
      dim.getBlock({ x: ox + x, y: oy - 1, z: oz + z }).setType(stone);
    }
  }
  // Outer walls with corner towers, height 8
  for (let y = 0; y < 8; y++) {
    for (let x = -10; x <= 10; x++) {
      dim.getBlock({ x: ox + x, y: oy + y, z: oz - 10 }).setType(y === 3 && (x === -1 || x === 0 || x === 1) ? "minecraft:air" : brick);
      dim.getBlock({ x: ox + x, y: oy + y, z: oz + 10 }).setType(brick);
    }
    for (let z = -10; z <= 10; z++) {
      dim.getBlock({ x: ox - 10, y: oy + y, z: oz + z }).setType(brick);
      dim.getBlock({ x: ox + 10, y: oy + y, z: oz + z }).setType(brick);
    }
  }
  // Corner towers height 12 with glow caps
  const corners = [[-10, -10], [10, -10], [-10, 10], [10, 10]];
  for (const [cx, cz] of corners) {
    for (let y = 0; y < 12; y++) {
      dim.getBlock({ x: ox + cx, y: oy + y, z: oz + cz }).setType(obsidian);
    }
    dim.getBlock({ x: ox + cx, y: oy + 12, z: oz + cz }).setType(glow);
  }
  // Inner keep 7x7, height 6, with door gap on north wall
  for (let x = -3; x <= 3; x++) {
    for (let z = -3; z <= 3; z++) {
      dim.getBlock({ x: ox + x, y: oy - 1, z: oz + z }).setType(obsidian);
      for (let y = 0; y < 6; y++) {
        const wall = (Math.abs(x) === 3 || Math.abs(z) === 3);
        const doorway = (z === -3 && x === 0 && y < 2);
        dim.getBlock({ x: ox + x, y: oy + y, z: oz + z }).setType(wall && !doorway ? brick : "minecraft:air");
      }
      if (x === 0 && z === 0) {
        dim.getBlock({ x: ox + x, y: oy + 6, z: oz + z }).setType(glow);
      }
    }
  }
  // Interior lighting
  dim.getBlock({ x: ox + 2, y: oy + 3, z: oz + 2 }).setType(glow);
  dim.getBlock({ x: ox - 2, y: oy + 3, z: oz - 2 }).setType(glow);
}

// Fill the keep with enchanted weapons and gear in chests.
function fillLoot(origin) {
  const dim = world.getDimension("soulkeeper:underworld");
  const ox = origin.x;
  const oz = origin.z;
  const oy = 64;
  const chestSpots = [
    { x: ox - 2, y: oy, z: oz - 2, gear: "sword" },
    { x: ox + 2, y: oy, z: oz - 2, gear: "armor" },
    { x: ox - 2, y: oy, z: oz + 2, gear: "tools" }
  ];
  for (const spot of chestSpots) {
    dim.getBlock(spot).setType("minecraft:chest");
    const inv = dim.getBlock(spot).getComponent(EntityComponentTypes.Inventory).container;
    if (spot.gear === "sword") {
      const sword = new ItemStack("minecraft:netherite_sword", 1);
      sword.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("sharpness"), level: 5 });
      sword.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("unbreaking"), level: 3 });
      inv.setItem(0, sword);
    } else if (spot.gear === "armor") {
      const helm = new ItemStack("minecraft:netherite_helmet", 1);
      helm.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("protection"), level: 4 });
      inv.setItem(0, helm);
      const chest = new ItemStack("minecraft:netherite_chestplate", 1);
      chest.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("protection"), level: 4 });
      inv.setItem(1, chest);
      const legs = new ItemStack("minecraft:netherite_leggings", 1);
      legs.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("protection"), level: 4 });
      inv.setItem(2, legs);
      const boots = new ItemStack("minecraft:netherite_boots", 1);
      boots.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("feather_falling"), level: 4 });
      inv.setItem(3, boots);
    } else {
      const pick = new ItemStack("minecraft:netherite_pickaxe", 1);
      pick.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("efficiency"), level: 5 });
      inv.setItem(0, pick);
      const bow = new ItemStack("minecraft:bow", 1);
      bow.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get("power"), level: 5 });
      inv.setItem(1, bow);
      inv.setItem(2, new ItemStack("minecraft:arrow", 64));
    }
  }
}

// /soulkeeper <name> true|false handled from chat, so it works without cheats.
world.beforeEvents.chatSend.subscribe((event) => {
  const msg = event.message.trim();
  if (!msg.toLowerCase().startsWith("/soulkeeper ")) return;
  event.cancel = true;
  const parts = msg.split(/\s+/);
  const sender = event.sender;
  system.run(() => {
    if (parts.length !== 3 || (parts[2] !== "true" && parts[2] !== "false")) {
      sender.sendMessage("Usage: /soulkeeper <player name> true|false");
      return;
    }
    const targetName = parts[1];
    const target = world.getAllPlayers().find(p => key(p.name) === key(targetName));
    if (!target) {
      sender.sendMessage("No player found with that name.");
      return;
    }
    if (parts[2] === "true") {
      allowed.add(key(target.name));
      target.sendMessage("The Soulkeeper has opened your path to the Underworld.");
      sender.sendMessage(target.name + " may now enter the Underworld.");
    } else {
      allowed.delete(key(target.name));
      target.sendMessage("The Soulkeeper has closed your path to the Underworld.");
      sender.sendMessage(target.name + " may no longer enter the Underworld.");
    }
  });
});

// Block placement and mob spawning in the Underworld are denied for everyone.
world.beforeEvents.playerPlaceBlock.subscribe((event) => {
  const dim = event.block.dimension;
  if (dim.id === "soulkeeper:underworld") {
    event.cancel = true;
    system.run(() => event.player.sendMessage("The Underworld rejects your blocks."));
  }
});

world.afterEvents.entitySpawn.subscribe((event) => {
  const e = event.entity;
  if (!e || e.typeId === "minecraft:player") return;
  if (e.dimension.id === "soulkeeper:underworld" && !mobBypass) {
    system.run(() => { try { e.remove(); } catch { } });
  }
});

// Allow mobs only while a /soulkeeper operator toggled spawning for the caster.
let mobBypass = false;
world.beforeEvents.chatSend.subscribe((event) => {
  const msg = event.message.trim().toLowerCase();
  if (msg.startsWith("/soulkeepermobs ")) {
    event.cancel = true;
    const arg = msg.split(/\s+/)[1];
    system.run(() => {
      mobBypass = arg === "true";
      event.sender.sendMessage("Underworld mob spawning: " + (mobBypass ? "on" : "off"));
    });
  }
});

// Gate entry: teleport allowed players who fall below y -64 in the Overworld into the deeper void layer.
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const dim = player.dimension;
    if (dim.id === "minecraft:overworld" && player.location.y < -60 && isAllowed(player)) {
      player.teleport({ x: 0, y: 64, z: 0 }, { dimension: world.getDimension("soulkeeper:underworld") });
      player.sendMessage("You descend into the Underworld.");
      if (!castleBuilt) {
        castleBuilt = true;
        buildCastle({ x: 0, z: 0 });
        fillLoot({ x: 0, z: 0 });
        player.sendMessage("The Soulkeeper Castle rises before you, its vaults sealed until now.");
      }
    }
  }
}, 20);
