// Synthetic jobs captured from the existing non-persisting solver. Keep layout
// tests offline so a viewport/locale matrix does not exhaust API rate limits.
export const single = {
  total_sheets: 1, total_waste_area: 1443200, overall_efficiency: 51.89333333333333,
  algorithm_used: 'best_fit_2d',
  sheets: [{
    stock_format_id: 'sheet_1', sheet_width: 1200, sheet_height: 2500,
    used_area: 1556800, waste_area: 1443200, efficiency: 51.89333333333334, parts_count: 8,
    parts: [
      { part_id: 'shelf_back_1', width: 400, height: 800, x: 0, y: 0, rotated: true },
      { part_id: 'shelf_back_2', width: 400, height: 800, x: 0, y: 803, rotated: true },
      { part_id: 'shelf_bottom_1', width: 280, height: 780, x: 0, y: 1606, rotated: true },
      { part_id: 'shelf_bottom_2', width: 280, height: 780, x: 283, y: 1606, rotated: true },
      { part_id: 'shelf_side_1', width: 300, height: 400, x: 403, y: 0, rotated: false },
      { part_id: 'shelf_side_2', width: 300, height: 400, x: 403, y: 403, rotated: false },
      { part_id: 'shelf_side_3', width: 300, height: 400, x: 403, y: 806, rotated: false },
      { part_id: 'shelf_side_4', width: 400, height: 300, x: 403, y: 1209, rotated: true },
    ],
  }],
};

export const mixed = {
  total_sheets: 2, total_waste_area: 1230000, overall_efficiency: 70.71428571428571,
  algorithm_used: 'best_fit_2d', optimization_goal: 'cost', total_cost: 850,
  sheets: [
    {
      stock_format_id: 'sheet_1', sheet_width: 1200, sheet_height: 2500,
      used_area: 1980000, waste_area: 1020000, efficiency: 66, parts_count: 2,
      parts: [
        { part_id: 'part_1_1', width: 900, height: 1100, x: 0, y: 0, rotated: false },
        { part_id: 'part_1_2', width: 900, height: 1100, x: 0, y: 1103, rotated: false },
      ],
    },
    {
      stock_format_id: 'sheet_2', sheet_width: 1000, sheet_height: 1200,
      used_area: 990000, waste_area: 210000, efficiency: 82.5, parts_count: 1,
      parts: [{ part_id: 'part_1_3', width: 900, height: 1100, x: 0, y: 0, rotated: false }],
    },
  ],
};
