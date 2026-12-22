// The sample data of OfficeStockView's frames (design/apps/trade.figcraft#93963), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { OfficeStockViewProps } from "./office-stock.tsx";

export const fixture = {
  /** Frame 93963. */
  main: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value: "17",
  },
  /** Frame 94536. */
  mainPhone: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    value: "17",
  },
  /** Frame 95056. */
  partOpen: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 1,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    partOpen: true,
    value: "17",
  },
  /** Frame 95806. */
  partOpenPhone: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 1,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    partOpen: true,
    value: "17",
  },
  /** Frame 96066. */
  transferred: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 1,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
      {
        id: "3",
        meta: "Today, 9:02 am · Pat Marsh to send",
        what: "Jo Marsh asked for 2 from the Warehouse for Van 1",
      },
    ],
    days: 14,
    label: "Transfer 2 from the Warehouse to Van 1",
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value115: "8",
    value116: "2",
    van4: "Van 1",
    value117: "16 · 2 asked",
    value118: "3",
    van5: "Van 2",
    value119: "2",
    value120: "2",
    van6: "Van 3",
    value121: "2",
    value122: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
      {
        id: "5",
        meta: "Today, 9:02 am · Pat Marsh to send",
        what: "Jo Marsh asked for 2 from the Warehouse for Van 1",
      },
    ],
    count3: 2,
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    value123: "None · 2 asked",
    transferred: true,
    value: "17",
  },
  /** Frame 96833. */
  transferredPhone: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 1,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
      {
        id: "3",
        meta: "Today, 9:02 am · Pat Marsh to send",
        what: "Jo Marsh asked for 2 from the Warehouse for Van 1",
      },
    ],
    days: 14,
    label: "Transfer 2 from the Warehouse to Van 1",
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value115: "8",
    value116: "2",
    van4: "Van 1",
    value117: "16 · 2 asked",
    value118: "3",
    van5: "Van 2",
    value119: "2",
    value120: "2",
    van6: "Van 3",
    value121: "2",
    value122: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
      {
        id: "5",
        meta: "Today, 9:02 am · Pat Marsh to send",
        what: "Jo Marsh asked for 2 from the Warehouse for Van 1",
      },
    ],
    count3: 2,
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value123: "None · 2 asked",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    transferred: true,
    value: "17",
  },
  /** Frame 97619. */
  belowMinimum: {
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    count2: 5,
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    pageCount: "17",
    count: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    belowMinimum: true,
    value: "17",
  },
  /** Frame 97976. */
  belowMinimumPhone: {
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    count2: 5,
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    pageCount: "17",
    count: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    belowMinimum: true,
    value: "17",
  },
  /** Frame 98573. */
  empty: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    empty: true,
    value: "17",
  },
  /** Frame 98792. */
  emptyPhone: {
    pageCount: "17",
    count: "5",
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
        dataTableCells: [
          {
            id: "1",
            content: "text",
            value: "14",
          },
          {
            id: "2",
            content: "text",
            value: "3",
          },
          {
            id: "3",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "4",
            content: "text",
            value: "2",
          },
        ],
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
        dataTableCells: [
          {
            id: "5",
            content: "text",
            value: "24",
          },
          {
            id: "6",
            content: "text",
            value: "4",
          },
          {
            id: "7",
            content: "text",
            value: "3",
          },
          {
            id: "8",
            content: "destructive",
            value: "1, minimum 2",
          },
        ],
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "9",
            content: "destructive",
            value: "8, minimum 20",
          },
          {
            id: "10",
            content: "text",
            value: "5",
          },
          {
            id: "11",
            content: "destructive",
            value: "1, minimum 4",
          },
          {
            id: "12",
            content: "text",
            value: "4",
          },
        ],
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
        dataTableCells: [
          {
            id: "13",
            content: "text",
            value: "16",
          },
          {
            id: "14",
            content: "destructive",
            value: "None, minimum 2",
          },
          {
            id: "15",
            content: "text",
            value: "3",
          },
          {
            id: "16",
            content: "text",
            value: "2",
          },
        ],
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    count3: 5,
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    empty: true,
    value: "17",
  },
  /** Frame 98213. */
  noMatch: {
    pageCount: "17",
    count: 5,
    workRows: [
      {
        id: "1",
        attention: "None left in Van 2",
        fact3: "19 in all places",
        line: "Warehouse: 14 · Van 1: 3 · Van 2: none · Van 3: 2",
        title: "Ceramic disc cartridge 35 mm",
        divider: false,
      },
      {
        id: "2",
        attention: "Below minimum in Van 3",
        fact3: "32 in all places",
        line: "Warehouse: 24 · Van 1: 4 · Van 2: 3 · Van 3: 1",
        title: "Copper tube 15 mm, 3 m",
        divider: true,
      },
      {
        id: "3",
        attention: "Below minimum in the Warehouse and Van 2",
        fact3: "18 in all places",
        line: "Warehouse: 8 · Van 1: 5 · Van 2: 1 · Van 3: 4",
        title: "Flexi hose 450 mm",
        divider: true,
      },
      {
        id: "4",
        attention: "None left in Van 1",
        fact3: "21 in all places",
        line: "Warehouse: 16 · Van 1: none · Van 2: 3 · Van 3: 2",
        title: "PVC trap 50 mm",
        divider: true,
      },
      {
        id: "5",
        attention: "Below minimum in the Warehouse",
        fact3: "6 in all places",
        line: "Warehouse: 3 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tempering valve 15 mm",
        divider: true,
      },
    ],
    count2: 5,
    van: "Van 1",
    van2: "Van 2",
    van3: "Van 3",
    dataTableRows5: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    description: "Each · 21 in all places",
    part: "PVC trap 50 mm",
    dataTableRows4: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16 · 2 asked",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None · 2 asked",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    workRows3: [
      {
        id: "1",
        fact1: "Wed 9 Dec, 8 to 10 am",
        fact2: "Sam Okafor, Van 1",
        fact3: "Needs 1",
        line: "88 Marion Street, Leichhardt · Belle & Hart BH‑11885",
        title: "Blocked kitchen sink",
      },
    ],
    timelineEntries2: [
      {
        id: "1",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "2",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    days: 14,
    person: "Pat Marsh",
    count3: 5,
    part2: "PVC trap 50 mm",
    from: "Warehouse",
    to: "Van 1",
    dataTableRows2: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        state: "default",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        state: "default",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        state: "active",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        state: "default",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        state: "default",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        state: "default",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        state: "default",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        state: "default",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        state: "default",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        state: "default",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        state: "default",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        state: "default",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        state: "default",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        state: "default",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        state: "default",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        state: "default",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    value117: "None",
    value115: "16",
    van4: "Van 1",
    value123: "None · 2 asked",
    value116: "8",
    van5: "Van 2",
    value118: "2",
    value119: "3",
    van6: "Van 3",
    value120: "2",
    value121: "2",
    timelineEntries: [
      {
        id: "1",
        meta: "Wed 2 Dec, 11:40 am · Blocked laundry tub, 12 Constitution Road, Dulwich Hill",
        what: "Dale Nguyen used 1 from Van 2",
      },
      {
        id: "2",
        meta: "Thu 3 Dec, 10:05 am · Reece order 4468102",
        what: "Pat Marsh received 12 into the Warehouse",
      },
      {
        id: "3",
        meta: "Fri 4 Dec, 2:10 pm · Sent by Pat Marsh",
        what: "Van 2 received 2 from the Warehouse",
      },
      {
        id: "4",
        meta: "Mon 7 Dec, 8:10 am · Replace kitchen mixer, 14 Norton Street, Leichhardt",
        what: "Sam Okafor used 2 from Van 1",
      },
    ],
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        value2: "16",
        value3: "8",
        content: "text",
      },
      {
        id: "2",
        value: "Van 1",
        value2: "None",
        value3: "2",
        content: "destructive",
      },
      {
        id: "3",
        value: "Van 2",
        value2: "3",
        value3: "2",
        content: "text",
      },
      {
        id: "4",
        value: "Van 3",
        value2: "2",
        value3: "2",
        content: "text",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    value122: "2",
    workRows2: [
      {
        id: "1",
        fact3: "7 in all places",
        line: "Warehouse: 4 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Basin mixer, chrome",
        divider: false,
      },
      {
        id: "2",
        fact3: "26 in all places",
        line: "Warehouse: 18 · Van 1: 2 · Van 2: 3 · Van 3: 3",
        title: "Cistern inlet valve",
        divider: true,
      },
      {
        id: "3",
        fact3: "17 in all places",
        line: "Warehouse: 11 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Cistern outlet valve",
        divider: true,
      },
      {
        id: "4",
        fact3: "10 in all places",
        line: "Warehouse: 6 · Van 1: 2 · Van 3: 2",
        title: "Cooktop thermocouple",
        divider: true,
      },
      {
        id: "5",
        fact3: "18 in all places",
        line: "Warehouse: 12 · Van 1: 2 · Van 2: 2 · Van 3: 2",
        title: "Copper tube 20 mm, 3 m",
        divider: true,
      },
      {
        id: "6",
        fact3: "2 in all places",
        line: "Warehouse: 2",
        title: "Electric hot water unit 250 L",
        divider: true,
      },
      {
        id: "7",
        fact3: "44 in all places",
        line: "Warehouse: 30 · Van 1: 5 · Van 2: 5 · Van 3: 4",
        title: "Flexi hose 300 mm",
        divider: true,
      },
      {
        id: "8",
        fact3: "58 in all places",
        line: "Warehouse: 40 · Van 1: 6 · Van 2: 7 · Van 3: 5",
        title: "Mini cistern cock 15 mm",
        divider: true,
      },
      {
        id: "9",
        fact3: "8 in all places",
        line: "Warehouse: 5 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Pressure limiting valve 500 kPa",
        divider: true,
      },
      {
        id: "10",
        fact3: "82 in all places",
        line: "Warehouse: 60 · Van 1: 7 · Van 2: 6 · Van 3: 9",
        title: "PTFE tape",
        divider: true,
      },
      {
        id: "11",
        fact3: "12 in all places",
        line: "Warehouse: 9 · Van 1: 1 · Van 2: 2",
        title: "PVC pipe 100 mm, 3 m",
        divider: true,
      },
      {
        id: "12",
        fact3: "9 in all places",
        line: "Warehouse: 6 · Van 1: 1 · Van 2: 1 · Van 3: 1",
        title: "Tap washers 12 mm",
        divider: true,
      },
    ],
    count4: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
        value3: "19",
        dataTableCells: [
          {
            id: "1",
            value: "14",
            content: "text",
          },
          {
            id: "2",
            value: "3",
            content: "text",
          },
          {
            id: "3",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "4",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
        value3: "32",
        dataTableCells: [
          {
            id: "5",
            value: "24",
            content: "text",
          },
          {
            id: "6",
            value: "4",
            content: "text",
          },
          {
            id: "7",
            value: "3",
            content: "text",
          },
          {
            id: "8",
            value: "1, minimum 2",
            content: "destructive",
          },
        ],
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
        value3: "18",
        dataTableCells: [
          {
            id: "9",
            value: "8, minimum 20",
            content: "destructive",
          },
          {
            id: "10",
            value: "5",
            content: "text",
          },
          {
            id: "11",
            value: "1, minimum 4",
            content: "destructive",
          },
          {
            id: "12",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
        value3: "21",
        dataTableCells: [
          {
            id: "13",
            value: "16",
            content: "text",
          },
          {
            id: "14",
            value: "None, minimum 2",
            content: "destructive",
          },
          {
            id: "15",
            value: "3",
            content: "text",
          },
          {
            id: "16",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        value3: "6",
        dataTableCells: [
          {
            id: "17",
            value: "3, minimum 4",
            content: "destructive",
          },
          {
            id: "18",
            value: "1",
            content: "text",
          },
          {
            id: "19",
            value: "1",
            content: "text",
          },
          {
            id: "20",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        value3: "7",
        dataTableCells: [
          {
            id: "21",
            value: "4",
            content: "text",
          },
          {
            id: "22",
            value: "1",
            content: "text",
          },
          {
            id: "23",
            value: "1",
            content: "text",
          },
          {
            id: "24",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        value3: "26",
        dataTableCells: [
          {
            id: "25",
            value: "18",
            content: "text",
          },
          {
            id: "26",
            value: "2",
            content: "text",
          },
          {
            id: "27",
            value: "3",
            content: "text",
          },
          {
            id: "28",
            value: "3",
            content: "text",
          },
        ],
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        value3: "17",
        dataTableCells: [
          {
            id: "29",
            value: "11",
            content: "text",
          },
          {
            id: "30",
            value: "2",
            content: "text",
          },
          {
            id: "31",
            value: "2",
            content: "text",
          },
          {
            id: "32",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        value3: "10",
        dataTableCells: [
          {
            id: "33",
            value: "6",
            content: "text",
          },
          {
            id: "34",
            value: "2",
            content: "text",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        value3: "18",
        dataTableCells: [
          {
            id: "37",
            value: "12",
            content: "text",
          },
          {
            id: "38",
            value: "2",
            content: "text",
          },
          {
            id: "39",
            value: "2",
            content: "text",
          },
          {
            id: "40",
            value: "2",
            content: "text",
          },
        ],
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        value3: "2",
        dataTableCells: [
          {
            id: "41",
            value: "2",
            content: "text",
          },
          {
            id: "42",
            content: "empty",
          },
          {
            id: "43",
            content: "empty",
          },
          {
            id: "44",
            content: "empty",
          },
        ],
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        value3: "44",
        dataTableCells: [
          {
            id: "45",
            value: "30",
            content: "text",
          },
          {
            id: "46",
            value: "5",
            content: "text",
          },
          {
            id: "47",
            value: "5",
            content: "text",
          },
          {
            id: "48",
            value: "4",
            content: "text",
          },
        ],
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        value3: "58",
        dataTableCells: [
          {
            id: "49",
            value: "40",
            content: "text",
          },
          {
            id: "50",
            value: "6",
            content: "text",
          },
          {
            id: "51",
            value: "7",
            content: "text",
          },
          {
            id: "52",
            value: "5",
            content: "text",
          },
        ],
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        value3: "8",
        dataTableCells: [
          {
            id: "53",
            value: "5",
            content: "text",
          },
          {
            id: "54",
            value: "1",
            content: "text",
          },
          {
            id: "55",
            value: "1",
            content: "text",
          },
          {
            id: "56",
            value: "1",
            content: "text",
          },
        ],
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        value3: "82",
        dataTableCells: [
          {
            id: "57",
            value: "60",
            content: "text",
          },
          {
            id: "58",
            value: "7",
            content: "text",
          },
          {
            id: "59",
            value: "6",
            content: "text",
          },
          {
            id: "60",
            value: "9",
            content: "text",
          },
        ],
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        value3: "12",
        dataTableCells: [
          {
            id: "61",
            value: "9",
            content: "text",
          },
          {
            id: "62",
            value: "1",
            content: "text",
          },
          {
            id: "63",
            value: "2",
            content: "text",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        value3: "9",
        dataTableCells: [
          {
            id: "65",
            value: "6",
            content: "text",
          },
          {
            id: "66",
            value: "1",
            content: "text",
          },
          {
            id: "67",
            value: "1",
            content: "text",
          },
          {
            id: "68",
            value: "1",
            content: "text",
          },
        ],
      },
    ],
    query: "elbow",
    query2: "elbow",
    noMatch: true,
  },
} satisfies Record<string, Partial<OfficeStockViewProps>>;
