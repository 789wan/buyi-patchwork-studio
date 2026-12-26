import type { Resource, ResourceCategory } from './types'
import managed from './managed.json'

export const categories: ResourceCategory[] = [
  {
    "id": "all",
    "name": "全部"
  },
  {
    "id": "basic",
    "name": "基础图形"
  },
  {
    "id": "plants",
    "name": "花卉植物"
  },
  {
    "id": "food",
    "name": "水果食物"
  },
  {
    "id": "animals",
    "name": "动物"
  },
  {
    "id": "objects",
    "name": "日常物品"
  },
  {
    "id": "decorations",
    "name": "装饰元素"
  },
  {
    "id": "letters",
    "name": "字母数字"
  }
]

const builtinResources: Resource[] = [
  {
    id: 'shouzhuo-swallow', name: '燕子', type: 'element', categoryId: 'animals', dataFormat: 'resource',
    thumbnailPath: './packages/shouzhuo-swallow.png', dataPath: './packages/shouzhuo-swallow.buyi-resource.json',
  },
  {
    id: 'tomato-garden',
    name: '番茄枝叶',
    type: 'pattern',
    categoryId: 'plants',
    thumbnailPath: './patterns/tomato-garden.png',
    dataPath: './patterns/tomato-garden.json',
  },
  {
    "id": "tomato",
    "name": "番茄果实",
    "type": "element",
    "categoryId": "food",
    "thumbnailPath": "./elements/tomato.svg",
    "dataPath": "./elements/tomato.svg",
    "textileId": "brick"
  },
  {
    "id": "leaf",
    "name": "缝叶",
    "type": "element",
    "categoryId": "plants",
    "thumbnailPath": "./elements/leaf.svg",
    "dataPath": "./elements/leaf.svg",
    "textileId": "sage"
  },
  {
    "id": "blossom",
    "name": "五瓣花",
    "type": "element",
    "categoryId": "plants",
    "thumbnailPath": "./elements/blossom.svg",
    "dataPath": "./elements/blossom.svg",
    "textileId": "gold"
  },
  {
    "id": "ring",
    "name": "镂空圆环",
    "type": "element",
    "categoryId": "basic",
    "thumbnailPath": "./elements/ring.svg",
    "dataPath": "./elements/ring.svg",
    "textileId": "blue"
  },
  {
    "id": "calyx",
    "name": "番茄果蒂",
    "type": "element",
    "categoryId": "plants",
    "thumbnailPath": "./elements/calyx.svg",
    "dataPath": "./elements/calyx.svg",
    "textileId": "olive"
  },
  {
    "id": "vine",
    "name": "番茄藤蔓",
    "type": "element",
    "categoryId": "plants",
    "thumbnailPath": "./elements/vine.svg",
    "dataPath": "./elements/vine.svg",
    "textileId": "olive"
  },
  {
    "id": "letter-A",
    "name": "字母 A",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-A.svg",
    "dataPath": "./elements/letter-A.svg",
    "letter": "A"
  },
  {
    "id": "letter-B",
    "name": "字母 B",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-B.svg",
    "dataPath": "./elements/letter-B.svg",
    "letter": "B"
  },
  {
    "id": "letter-C",
    "name": "字母 C",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-C.svg",
    "dataPath": "./elements/letter-C.svg",
    "letter": "C"
  },
  {
    "id": "letter-D",
    "name": "字母 D",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-D.svg",
    "dataPath": "./elements/letter-D.svg",
    "letter": "D"
  },
  {
    "id": "letter-E",
    "name": "字母 E",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-E.svg",
    "dataPath": "./elements/letter-E.svg",
    "letter": "E"
  },
  {
    "id": "letter-F",
    "name": "字母 F",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-F.svg",
    "dataPath": "./elements/letter-F.svg",
    "letter": "F"
  },
  {
    "id": "letter-G",
    "name": "字母 G",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-G.svg",
    "dataPath": "./elements/letter-G.svg",
    "letter": "G"
  },
  {
    "id": "letter-H",
    "name": "字母 H",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-H.svg",
    "dataPath": "./elements/letter-H.svg",
    "letter": "H"
  },
  {
    "id": "letter-I",
    "name": "字母 I",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-I.svg",
    "dataPath": "./elements/letter-I.svg",
    "letter": "I"
  },
  {
    "id": "letter-J",
    "name": "字母 J",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-J.svg",
    "dataPath": "./elements/letter-J.svg",
    "letter": "J"
  },
  {
    "id": "letter-K",
    "name": "字母 K",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-K.svg",
    "dataPath": "./elements/letter-K.svg",
    "letter": "K"
  },
  {
    "id": "letter-L",
    "name": "字母 L",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-L.svg",
    "dataPath": "./elements/letter-L.svg",
    "letter": "L"
  },
  {
    "id": "letter-M",
    "name": "字母 M",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-M.svg",
    "dataPath": "./elements/letter-M.svg",
    "letter": "M"
  },
  {
    "id": "letter-N",
    "name": "字母 N",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-N.svg",
    "dataPath": "./elements/letter-N.svg",
    "letter": "N"
  },
  {
    "id": "letter-O",
    "name": "字母 O",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-O.svg",
    "dataPath": "./elements/letter-O.svg",
    "letter": "O"
  },
  {
    "id": "letter-P",
    "name": "字母 P",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-P.svg",
    "dataPath": "./elements/letter-P.svg",
    "letter": "P"
  },
  {
    "id": "letter-Q",
    "name": "字母 Q",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-Q.svg",
    "dataPath": "./elements/letter-Q.svg",
    "letter": "Q"
  },
  {
    "id": "letter-R",
    "name": "字母 R",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-R.svg",
    "dataPath": "./elements/letter-R.svg",
    "letter": "R"
  },
  {
    "id": "letter-S",
    "name": "字母 S",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-S.svg",
    "dataPath": "./elements/letter-S.svg",
    "letter": "S"
  },
  {
    "id": "letter-T",
    "name": "字母 T",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-T.svg",
    "dataPath": "./elements/letter-T.svg",
    "letter": "T"
  },
  {
    "id": "letter-U",
    "name": "字母 U",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-U.svg",
    "dataPath": "./elements/letter-U.svg",
    "letter": "U"
  },
  {
    "id": "letter-V",
    "name": "字母 V",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-V.svg",
    "dataPath": "./elements/letter-V.svg",
    "letter": "V"
  },
  {
    "id": "letter-W",
    "name": "字母 W",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-W.svg",
    "dataPath": "./elements/letter-W.svg",
    "letter": "W"
  },
  {
    "id": "letter-X",
    "name": "字母 X",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-X.svg",
    "dataPath": "./elements/letter-X.svg",
    "letter": "X"
  },
  {
    "id": "letter-Y",
    "name": "字母 Y",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-Y.svg",
    "dataPath": "./elements/letter-Y.svg",
    "letter": "Y"
  },
  {
    "id": "letter-Z",
    "name": "字母 Z",
    "type": "element",
    "categoryId": "letters",
    "thumbnailPath": "./elements/letter-Z.svg",
    "dataPath": "./elements/letter-Z.svg",
    "letter": "Z"
  }
,
  {
    id: 'shouzhuo-study-leaf', name: '守拙测试·叶片', type: 'element', categoryId: 'plants',
    thumbnailPath: './elements/shouzhuo-study-leaf.svg', dataPath: './elements/shouzhuo-study-leaf.svg', textileId: 'sage',
  },
  {
    id: 'shouzhuo-study-apple', name: '守拙测试·苹果拼布', type: 'pattern', categoryId: 'plants',
    thumbnailPath: './patterns/shouzhuo-study-apple.png', dataPath: './patterns/shouzhuo-study-apple.json',
  },
  {"id": "buyi-heart", "name": "爱心", "type": "element", "categoryId": "decorations", "textileId": "brick", "dataPath": "./elements/buyi-heart.svg", "thumbnailPath": "./elements/buyi-heart.svg"},
  {"id": "buyi-moon", "name": "弯月", "type": "element", "categoryId": "decorations", "textileId": "gold", "dataPath": "./elements/buyi-moon.svg", "thumbnailPath": "./elements/buyi-moon.svg"},
  {"id": "buyi-cloud", "name": "云朵", "type": "element", "categoryId": "decorations", "textileId": "cream", "dataPath": "./elements/buyi-cloud.svg", "thumbnailPath": "./elements/buyi-cloud.svg"},
  {"id": "buyi-kite", "name": "纸鸢", "type": "element", "categoryId": "objects", "textileId": "blue", "dataPath": "./elements/buyi-kite.svg", "thumbnailPath": "./elements/buyi-kite.svg"},
  {"id": "buyi-pennant", "name": "燕尾旗", "type": "element", "categoryId": "decorations", "textileId": "brick", "dataPath": "./elements/buyi-pennant.svg", "thumbnailPath": "./elements/buyi-pennant.svg"},
  {"id": "buyi-bow", "name": "蝴蝶结", "type": "element", "categoryId": "decorations", "textileId": "blue", "dataPath": "./elements/buyi-bow.svg", "thumbnailPath": "./elements/buyi-bow.svg"},
  {"id": "buyi-tulip", "name": "郁金香", "type": "element", "categoryId": "plants", "textileId": "brick", "dataPath": "./elements/buyi-tulip.svg", "thumbnailPath": "./elements/buyi-tulip.svg"},
  {"id": "buyi-sprout", "name": "双叶芽", "type": "element", "categoryId": "plants", "textileId": "sage", "dataPath": "./elements/buyi-sprout.svg", "thumbnailPath": "./elements/buyi-sprout.svg"},
  {"id": "buyi-pine", "name": "松树", "type": "element", "categoryId": "plants", "textileId": "olive", "dataPath": "./elements/buyi-pine.svg", "thumbnailPath": "./elements/buyi-pine.svg"},
  {"id": "buyi-mushroom", "name": "小蘑菇", "type": "element", "categoryId": "plants", "textileId": "gold", "dataPath": "./elements/buyi-mushroom.svg", "thumbnailPath": "./elements/buyi-mushroom.svg"},
  {"id": "buyi-pear", "name": "香梨", "type": "element", "categoryId": "food", "textileId": "sage", "dataPath": "./elements/buyi-pear.svg", "thumbnailPath": "./elements/buyi-pear.svg"},
  {"id": "buyi-lemon", "name": "柠檬", "type": "element", "categoryId": "food", "textileId": "gold", "dataPath": "./elements/buyi-lemon.svg", "thumbnailPath": "./elements/buyi-lemon.svg"},
  {"id": "buyi-bread", "name": "吐司", "type": "element", "categoryId": "food", "textileId": "cream", "dataPath": "./elements/buyi-bread.svg", "thumbnailPath": "./elements/buyi-bread.svg"},
  {"id": "buyi-fish", "name": "小鱼", "type": "element", "categoryId": "animals", "textileId": "blue", "dataPath": "./elements/buyi-fish.svg", "thumbnailPath": "./elements/buyi-fish.svg"},
  {"id": "buyi-cat", "name": "猫咪", "type": "element", "categoryId": "animals", "textileId": "cream", "dataPath": "./elements/buyi-cat.svg", "thumbnailPath": "./elements/buyi-cat.svg"},
  {"id": "buyi-bird", "name": "林鸟", "type": "element", "categoryId": "animals", "textileId": "sage", "dataPath": "./elements/buyi-bird.svg", "thumbnailPath": "./elements/buyi-bird.svg"},
  {"id": "buyi-whale", "name": "小鲸鱼", "type": "element", "categoryId": "animals", "textileId": "blue", "dataPath": "./elements/buyi-whale.svg", "thumbnailPath": "./elements/buyi-whale.svg"},
  {"id": "buyi-house", "name": "小屋", "type": "element", "categoryId": "objects", "textileId": "brick", "dataPath": "./elements/buyi-house.svg", "thumbnailPath": "./elements/buyi-house.svg"},
  {"id": "buyi-mitten", "name": "连指手套", "type": "element", "categoryId": "objects", "textileId": "blue", "dataPath": "./elements/buyi-mitten.svg", "thumbnailPath": "./elements/buyi-mitten.svg"},
  {"id": "buyi-dress", "name": "背心裙", "type": "element", "categoryId": "objects", "textileId": "brick", "dataPath": "./elements/buyi-dress.svg", "thumbnailPath": "./elements/buyi-dress.svg"},
  {"id": "buyi-vase", "name": "花瓶", "type": "element", "categoryId": "objects", "textileId": "blue", "dataPath": "./elements/buyi-vase.svg", "thumbnailPath": "./elements/buyi-vase.svg"},
  {"id": "buyi-bell", "name": "铃铛", "type": "element", "categoryId": "decorations", "textileId": "gold", "dataPath": "./elements/buyi-bell.svg", "thumbnailPath": "./elements/buyi-bell.svg"},

]

// The local publishing tool owns managed.json; hand-written resources keep their order.
const additions = managed as Resource[]
export const resources: Resource[] = [
  ...builtinResources.map(resource => additions.find(item => item.id === resource.id) ?? resource),
  ...additions.filter(resource => !builtinResources.some(item => item.id === resource.id)),
]
