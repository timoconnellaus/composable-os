// The sample data of OfficeStockView's frames (design/apps/trade.figcraft#93963), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { OfficeStockViewProps } from "./office-stock.tsx";

export const fixture = {
  /** Frame 93963. */
  main: {
    pageCount: 17,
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
    count: 5,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
  },
  /** Frame 94536. */
  mainPhone: {
    pageCount: 17,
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
    count: 5,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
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
    count2: 12,
  },
  /** Frame 95056. */
  partOpen: {
    pageCount: 17,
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
    count: 1,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    partOpen: true,
  },
  /** Frame 95806. */
  partOpenPhone: {
    pageCount: 17,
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
    count: 1,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    label: "Transfer 2 from the Warehouse to Van 1",
    partOpen: true,
  },
  /** Frame 96066. */
  transferred: {
    pageCount: 17,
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
    count: 1,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16 · 2 asked",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None · 2 asked",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    label: "Transfer 2 from the Warehouse to Van 1",
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    transferred: true,
  },
  /** Frame 96833. */
  transferredPhone: {
    pageCount: 17,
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
    count: 1,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16 · 2 asked",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None · 2 asked",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    label: "Transfer 2 from the Warehouse to Van 1",
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    transferred: true,
  },
  /** Frame 97619. */
  belowMinimum: {
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    count: 5,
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
    pageCount: 17,
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    belowMinimum: true,
  },
  /** Frame 97976. */
  belowMinimumPhone: {
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    count: 5,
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
    pageCount: 17,
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    belowMinimum: true,
  },
  /** Frame 98573. */
  empty: {
    pageCount: 17,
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
    count: 5,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    empty: true,
  },
  /** Frame 98792. */
  emptyPhone: {
    pageCount: 17,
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
    count: 5,
    dataTableRows4: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
    ],
    description: "Each · 21 in all places",
    dataTableRows3: [
      {
        id: "1",
        value: "Warehouse",
        content: "text",
        value2: "16",
        value3: "8",
      },
      {
        id: "2",
        value: "Van 1",
        content: "destructive",
        value2: "None",
        value3: "2",
      },
      {
        id: "3",
        value: "Van 2",
        content: "text",
        value2: "3",
        value3: "2",
      },
      {
        id: "4",
        value: "Van 3",
        content: "text",
        value2: "2",
        value3: "2",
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
    dataTableRows2: [
      {
        id: "1",
        state: "default",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        state: "default",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        state: "default",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        state: "active",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        state: "default",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        state: "default",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        state: "default",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        state: "default",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        state: "default",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        state: "default",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        state: "default",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        state: "default",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        state: "default",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        state: "default",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        state: "default",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        state: "default",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        state: "default",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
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
    label: "Transfer 2 from the Warehouse to Van 1",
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
    count2: 12,
    dataTableRows: [
      {
        id: "1",
        value: "Ceramic disc cartridge 35 mm",
        value2: "each",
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
        value3: "19",
      },
      {
        id: "2",
        value: "Copper tube 15 mm, 3 m",
        value2: "length",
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
        value3: "32",
      },
      {
        id: "3",
        value: "Flexi hose 450 mm",
        value2: "each",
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
        value3: "18",
      },
      {
        id: "4",
        value: "PVC trap 50 mm",
        value2: "each",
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
        value3: "21",
      },
      {
        id: "5",
        value: "Tempering valve 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "17",
            content: "destructive",
            value: "3, minimum 4",
          },
          {
            id: "18",
            content: "text",
            value: "1",
          },
          {
            id: "19",
            content: "text",
            value: "1",
          },
          {
            id: "20",
            content: "text",
            value: "1",
          },
        ],
        value3: "6",
      },
      {
        id: "6",
        value: "Basin mixer, chrome",
        value2: "each",
        dataTableCells: [
          {
            id: "21",
            content: "text",
            value: "4",
          },
          {
            id: "22",
            content: "text",
            value: "1",
          },
          {
            id: "23",
            content: "text",
            value: "1",
          },
          {
            id: "24",
            content: "text",
            value: "1",
          },
        ],
        value3: "7",
      },
      {
        id: "7",
        value: "Cistern inlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "25",
            content: "text",
            value: "18",
          },
          {
            id: "26",
            content: "text",
            value: "2",
          },
          {
            id: "27",
            content: "text",
            value: "3",
          },
          {
            id: "28",
            content: "text",
            value: "3",
          },
        ],
        value3: "26",
      },
      {
        id: "8",
        value: "Cistern outlet valve",
        value2: "each",
        dataTableCells: [
          {
            id: "29",
            content: "text",
            value: "11",
          },
          {
            id: "30",
            content: "text",
            value: "2",
          },
          {
            id: "31",
            content: "text",
            value: "2",
          },
          {
            id: "32",
            content: "text",
            value: "2",
          },
        ],
        value3: "17",
      },
      {
        id: "9",
        value: "Cooktop thermocouple",
        value2: "each",
        dataTableCells: [
          {
            id: "33",
            content: "text",
            value: "6",
          },
          {
            id: "34",
            content: "text",
            value: "2",
          },
          {
            id: "35",
            content: "empty",
          },
          {
            id: "36",
            content: "text",
            value: "2",
          },
        ],
        value3: "10",
      },
      {
        id: "10",
        value: "Copper tube 20 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "37",
            content: "text",
            value: "12",
          },
          {
            id: "38",
            content: "text",
            value: "2",
          },
          {
            id: "39",
            content: "text",
            value: "2",
          },
          {
            id: "40",
            content: "text",
            value: "2",
          },
        ],
        value3: "18",
      },
      {
        id: "11",
        value: "Electric hot water unit 250 L",
        value2: "each",
        dataTableCells: [
          {
            id: "41",
            content: "text",
            value: "2",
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
        value3: "2",
      },
      {
        id: "12",
        value: "Flexi hose 300 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "45",
            content: "text",
            value: "30",
          },
          {
            id: "46",
            content: "text",
            value: "5",
          },
          {
            id: "47",
            content: "text",
            value: "5",
          },
          {
            id: "48",
            content: "text",
            value: "4",
          },
        ],
        value3: "44",
      },
      {
        id: "13",
        value: "Mini cistern cock 15 mm",
        value2: "each",
        dataTableCells: [
          {
            id: "49",
            content: "text",
            value: "40",
          },
          {
            id: "50",
            content: "text",
            value: "6",
          },
          {
            id: "51",
            content: "text",
            value: "7",
          },
          {
            id: "52",
            content: "text",
            value: "5",
          },
        ],
        value3: "58",
      },
      {
        id: "14",
        value: "Pressure limiting valve 500 kPa",
        value2: "each",
        dataTableCells: [
          {
            id: "53",
            content: "text",
            value: "5",
          },
          {
            id: "54",
            content: "text",
            value: "1",
          },
          {
            id: "55",
            content: "text",
            value: "1",
          },
          {
            id: "56",
            content: "text",
            value: "1",
          },
        ],
        value3: "8",
      },
      {
        id: "15",
        value: "PTFE tape",
        value2: "roll",
        dataTableCells: [
          {
            id: "57",
            content: "text",
            value: "60",
          },
          {
            id: "58",
            content: "text",
            value: "7",
          },
          {
            id: "59",
            content: "text",
            value: "6",
          },
          {
            id: "60",
            content: "text",
            value: "9",
          },
        ],
        value3: "82",
      },
      {
        id: "16",
        value: "PVC pipe 100 mm, 3 m",
        value2: "length",
        dataTableCells: [
          {
            id: "61",
            content: "text",
            value: "9",
          },
          {
            id: "62",
            content: "text",
            value: "1",
          },
          {
            id: "63",
            content: "text",
            value: "2",
          },
          {
            id: "64",
            content: "empty",
          },
        ],
        value3: "12",
      },
      {
        id: "17",
        value: "Tap washers 12 mm",
        value2: "box of 50",
        dataTableCells: [
          {
            id: "65",
            content: "text",
            value: "6",
          },
          {
            id: "66",
            content: "text",
            value: "1",
          },
          {
            id: "67",
            content: "text",
            value: "1",
          },
          {
            id: "68",
            content: "text",
            value: "1",
          },
        ],
        value3: "9",
      },
    ],
    empty: true,
  },
} satisfies Record<string, Partial<OfficeStockViewProps>>;
