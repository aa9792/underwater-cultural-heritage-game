export const regions=[
  {name:"東北角岩礁",sand:"#938477",gravel:"#424e48",water:"#0b3440",fog:.023,relief:1,canyon:1,current:.15,fish:22,rock:"#5f665d",rockHeight:.68,wood:false,burial:0,seed:104,clues:["船板","銅水龍頭"]},
  {name:"澎湖玄武岩",sand:"#af9d80",gravel:"#454547",water:"#103d46",fog:.026,relief:1.2,canyon:1.3,current:.42,fish:18,rock:"#414747",rockHeight:1.35,wood:true,burial:0,seed:291,clues:["商船船板","陶瓷器"]},
  {name:"臺灣西部砂泥",sand:"#9a8a70",gravel:"#645c50",water:"#283e37",fog:.047,relief:.54,canyon:.35,current:.20,fish:12,rock:"#70695a",rockHeight:.43,wood:false,burial:.88,seed:457,clues:["船錨","陶瓷碎片"]},
  {name:"綠島珊瑚礁",sand:"#b5a68b",gravel:"#545f65",water:"#092e55",fog:.019,relief:1.55,canyon:1.35,current:.25,fish:22,rock:"#65766e",rockHeight:1.1,wood:false,burial:.10,seed:681,clues:["金屬船件","玻璃器碎片"]},
  {name:"恆春半島礁谷",sand:"#b4a183",gravel:"#515d53",water:"#0b404c",fog:.025,relief:1.45,canyon:1.9,current:.32,fish:21,rock:"#646c52",rockHeight:.95,wood:true,burial:.22,seed:907,clues:["木造船肋","陶器碎片"]},
] as const;
export type Region=(typeof regions)[number];
