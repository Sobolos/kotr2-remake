// Якорные координаты узлов — пиксели PNG (4096×4096).
// Узлы, которых нет в списке, располагаются симуляцией.
const ANCHORS = {
  // Границы карты
  "north-west_map_border":      { x: 0, y: 196 },
  "north-east_map_border":      { x: 4096, y: 200 },
  "west_north_end_map":         { x: 0, y: 3850 },

  //пересечения
  "turbo_m1_e1_m1": {x: 600, y: 170},
  "turbo_m1_m2_m1": {x: 1200, y: 100},
  "turbo_m1_m1_m1": {x: 3800, y: 190},
  "turbo_m1_m2_m3": {x: 3290, y: 670},

  "t-cross_m3_e5":   {x: 3090, y: 1020},
  "t-cross_m3_s1":   {x: 3390, y: 1570},
  "t-cross_m3_s2":   {x: 2730, y: 2210},
  "t-cross_e2_s1":   {x: 3605, y: 1550},
  "t-cross_e2_s6":   {x: 3290, y: 2570},
  "t-cross-m3-e1":   {x: 310, y: 3620},
  "x-cross-m3-m2-1": {x: 940, y: 3650},
  "t-cross-m3-m2-2": {x: 845, y: 3650},
  "x-cross-m3-m2-1": {x: 940, y: 3650},
  "t_cross_m2_e1":   {x: 150, y: 3940},
  "t-cross_e1_s3":   {x: 190, y: 2300},
  "t-cross-m2-m2-1": {x: 850, y: 3570},
  "Almazniy_blockpost_01": {x: 2970, y: 2510},

  "roundbound_01_buhta_ringroad_01_ringroad_03_Buhta_road_01": {x: 1300, y: 500},
  "t-cross_buhta_ringroad_01_buhta_ringroad_02_buhta_road_02": {x: 1200, y: 500},
  "x-cross_buhta_ringroad_02_buhta_ringroad_03_buhta_road_02_Buhta_road_03": {x: 1200, y: 350},
  "t-cross_Podgorsk_ringroad_01_ringroad_04_Podgorsk_road_01": {x: 1870, y: 850},
  "t-cross_Podgorsk_ringroad_01_Podgorsk_ringroad_02_Podgorsk_road_02": {x: 1910, y: 790},
  "t-cross_Podgorsk_ringroad_02_ringroad_03_Podgorsk_road_03": {x: 2020, y: 840},
  "t-cross_Podgorsk_ringroad_03_Podgorsk_ringroad_04_Podgorsk_road_02": {x: 1950, y: 845},

  "x-cross_priozersk_ringroad_01_priozersk_ringroad_05_priozersk_road_04_Priozersk_road_01": {x: 980, y: 2650},
  "t-cross_ringroad_01_ringroad_02_road_05_01": {x: 780, y: 2350},
  "t-cross_ringroad_02_ringroad_02_road_02": {x: 800, y: 2270},
  "roundbound_priozersk_ringroad_02_priozersk_ringroad_03_priozersk_road_03_Priozersk_road_06": {x: 975, y: 2220},
  "t-cross_ringroad_04_ringroad_05_road_06": {x: 1010, y: 2560},
  "t-cross-Priozersk_road_04-Priozersk_road_05": {x: 860, y: 2320}, 
  "t-cross-Priozersk_road_04-Priozersk_road_06": {x: 950, y: 2350}, 

  "t-cross_Borovoe_bypass_borovoe_road_01": {x: 3050, y: 1850},
  "t-cross_Borovoe_bypass_borovoe_road_02": {x: 3100, y: 1815}, 
  "t-cross_Borovoe_bypass_borovoe_road_03": {x: 3125, y: 1815}, 
  "t-cross_e2_s6": {x: 3290, y: 2550},
  "t-cross_01_white_G2_yellow_s7": {x: 2910, y: 2575},
  "t-cross_yellow_s7_yellow_s6": {x: 3150, y: 2575},
  "t-cross_02_white_G2_yellow_s7": {x: 3160, y: 2720},
  "t-cross_01_white_G2_white_G2": {x: 2850, y: 2630},
  "t-cross_s2_s10": {x: 2640, y: 2880},


  //мосты
  "bridge_a_m1_1_1": {x: 1780, y: 110},
  "bridge_a_m1_1_2": {x: 1850, y: 220},
  "bridge_b_m3_1_1": {x: 3190, y: 650},
  "bridge_b_m3_1_1": {x: 3095, y: 695},

  "bridge_a_m1_2_1": {x: 2900, y: 290},
  "bridge_a_m1_2_2": {x: 3050, y: 310},

  "bridge_b_m3_2_1": {x: 1650, y: 3550},
  "bridge_b_m3_2_2": {x: 1625, y: 3560},
  "brige_b_m2_04_1":  {x: 1230, y: 600},
  "brige_b_m2_04_2":  {x: 1290, y: 530},


  // Города
  "borovoe_gate_1_east":   {x: 3180, y: 1670},
  "borovoe_gate_1_west":   {x: 3020, y: 1860},
  "shahty_east_gate_1":    {x: 1830, y: 2800},
  "shahty_west_gate_1":    {x: 1650, y: 2900},
  "west_yuzhniy_gate_01":  {x: 150, y: 3940},
  "east_yuzhniy_gate_01":  {x: 365, y: 3920},
  "Priozersk_south_gate_01":  {x: 950, y: 2680},
  "Priozersk_north-east_gate_01":  {x: 1050, y: 2200},
  "Priozersk_north-west_gate_01": {x: 800, y: 2250},
  "buhta_south_gate_01": {x: 1300, y: 550},
  "buhta_north_gate_01": {x: 1200, y: 320},
  "Zalessk_south_gate_01": {x: 180, y: 2800},
  "Zalessk_north_gate_01": {x: 210, y: 2700},
  "Yelnino_south_gate_01": {x: 190, y: 1130},
  "Yelnino_north_gate_01": {x: 210, y: 900},
  "Yelnino_south_gate_01": {x: 300, y: 1120},
  "Kluchi_east_gate_01": {x: 480, y: 510},
  "Kluchi_south_gate_01": {x: 600, y: 520},
  "Podgorsk_west_gate_01": {x: 1860, y: 890},
  "Podgorsk_east_gate_01": {x: 2040, y: 820},
  "nizhnegorsk_north_gate_01": {x: 3350, y: 800},
  "nizhnegorsk_south_gate_01": {x: 3510, y: 1000},
  "gorny_entry_nw": {x: 3630, y: 2300},
  "gorny_entry_se": {x: 3450, y: 2400},
  "Almazniy_north_gate_01": {x: 3270, y: 3200},
  "Almazniy_west_gate_01": {x: 3230, y: 3230},

};

function applyAnchors(nodes) {
  let applied = 0;
  for (const [id, anchor] of Object.entries(ANCHORS)) {
    if (nodes[id]) {
      nodes[id].x = anchor.x;
      nodes[id].y = anchor.y;
      nodes[id].fx = anchor.x;   // заморозка X
      nodes[id].fy = anchor.y;   // заморозка Y
      applied++;
    }
  }
  console.log(`[ANCHORS] Применено ${applied} из ${Object.keys(ANCHORS).length} якорей`);
}