---
title: "Stock: permissions and roles"
sidebar:
  label: "Permissions and roles"
  order: 3
editUrl: false
---

A tool with no permission of its own is held by admins and members as any tool is (a viewer only when its risk is `read`). A permission a tool names is held by the roles that list it; a **restricted** one is held by admins and by a staff account an admin granted it, and by nobody else; a **grantable** one can be granted to a staff account one by one.

## Permissions its tools declare

| Permission | Tools | Restricted | Grantable | Roles holding it | What a grant gives |
| --- | --- | --- | --- | --- | --- |
| `stockkeeping:count` | [places](/packs/stockkeeping/tools/#places), [stockList](/packs/stockkeeping/tools/#stocklist), [stockAt](/packs/stockkeeping/tools/#stockat), [stocktakes](/packs/stockkeeping/tools/#stocktakes), [stocktake](/packs/stockkeeping/tools/#stocktake), [startStocktake](/packs/stockkeeping/tools/#startstocktake), [count](/packs/stockkeeping/tools/#count), [finishStocktake](/packs/stockkeeping/tools/#finishstocktake), [undoFinish](/packs/stockkeeping/tools/#undofinish), [setMinimum](/packs/stockkeeping/tools/#setminimum), [transfers](/packs/stockkeeping/tools/#transfers), [askTransfer](/packs/stockkeeping/tools/#asktransfer), [sendTransfer](/packs/stockkeeping/tools/#sendtransfer), [receiveTransfer](/packs/stockkeeping/tools/#receivetransfer), [cancelTransfer](/packs/stockkeeping/tools/#canceltransfer) |   |   | `stockkeeping.stockroom` |   |
| `stockkeeping:use` | [useMine](/packs/stockkeeping/tools/#usemine), [putBackMine](/packs/stockkeeping/tools/#putbackmine), [sendMine](/packs/stockkeeping/tools/#sendmine), [undoSendMine](/packs/stockkeeping/tools/#undosendmine), [receiveMine](/packs/stockkeeping/tools/#receivemine), [undoReceiveMine](/packs/stockkeeping/tools/#undoreceivemine), [cancelMine](/packs/stockkeeping/tools/#cancelmine), [askMine](/packs/stockkeeping/tools/#askmine), [cancelAskMine](/packs/stockkeeping/tools/#cancelaskmine) |   | yes |   | Stock: take parts off a van or place they hold as they use them and put one back, and send and receive the transfers that leave it or come to it, and ask the warehouse for parts. For a {term:staffmember} with a van, or anyone with another role who carries stock. |

## Roles

### Stockroom (`stockkeeping.stockroom`)

Sees parts, places and stocktakes, and counts stock. Nothing else: no people, jobs, prices or settings.

|  |  |
| --- | --- |
| Permissions | `stockkeeping:count` |
| Reads | `stockkeeping.part`, `stockkeeping.place`, `stockkeeping.stocktake`, `stockkeeping.countline`, `stockkeeping.minimum`, `stockkeeping.transfer`, `stockkeeping.transferline`, `stockkeeping.arrival`, `stockkeeping.arrivalline`, `stockkeeping.unreceive`, `stockkeeping.unreceiveline` |

## Who may call, beyond permissions

| Tool | A person only | A person approves | Every staff account | Core permission |
| --- | --- | --- | --- | --- |
| [startStocktake](/packs/stockkeeping/tools/#startstocktake) |   | yes |   |   |
| [finishStocktake](/packs/stockkeeping/tools/#finishstocktake) |   | yes |   |   |
| [undoFinish](/packs/stockkeeping/tools/#undofinish) |   | yes |   |   |
| [myPlaces](/packs/stockkeeping/tools/#myplaces) | yes |   | yes |   |
| [myStockAt](/packs/stockkeeping/tools/#mystockat) | yes |   | yes |   |
| [myStocktake](/packs/stockkeeping/tools/#mystocktake) | yes |   | yes |   |
| [countMine](/packs/stockkeeping/tools/#countmine) | yes |   | yes |   |
| [useMine](/packs/stockkeeping/tools/#usemine) | yes |   |   |   |
| [putBackMine](/packs/stockkeeping/tools/#putbackmine) | yes |   |   |   |
| [sendTransfer](/packs/stockkeeping/tools/#sendtransfer) |   | yes |   |   |
| [receiveTransfer](/packs/stockkeeping/tools/#receivetransfer) |   | yes |   |   |
| [cancelTransfer](/packs/stockkeeping/tools/#canceltransfer) |   | yes |   |   |
| [myTransfers](/packs/stockkeeping/tools/#mytransfers) | yes |   | yes |   |
| [sendMine](/packs/stockkeeping/tools/#sendmine) | yes |   |   |   |
| [undoSendMine](/packs/stockkeeping/tools/#undosendmine) | yes |   |   |   |
| [receiveMine](/packs/stockkeeping/tools/#receivemine) | yes |   |   |   |
| [undoReceiveMine](/packs/stockkeeping/tools/#undoreceivemine) | yes |   |   |   |
| [cancelMine](/packs/stockkeeping/tools/#cancelmine) | yes |   |   |   |
| [partsToAsk](/packs/stockkeeping/tools/#partstoask) | yes |   | yes |   |
| [askMine](/packs/stockkeeping/tools/#askmine) | yes |   |   |   |
| [cancelAskMine](/packs/stockkeeping/tools/#cancelaskmine) | yes |   |   |   |
