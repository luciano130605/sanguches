import type { Combo, Group, Option, Preset, Product } from './types.js'

/**
 * Plantilla de una sanguchería de fiambres: pasos, ingredientes, "de la casa",
 * acompañamientos y combos. La usa el modo demo y el servidor cuando se crea
 * un local nuevo, para que no arranque vacío (después se edita todo desde el panel).
 */
export function buildTemplate(shopId: string, uid: () => string) {
  const data: [string, number, number, [string, number][]][] = [
    ['Pan', 1, 1, [['Francés', 0], ['Miga tostado', 0], ['Ciabatta', 600], ['Árabe', 0]]],
    ['Fiambre', 1, 3, [['Jamón cocido', 1800], ['Jamón crudo', 2800], ['Salame', 2000], ['Mortadela', 1500], ['Bondiola', 2600], ['Pavita', 2000], ['Lomito ahumado', 2400]]],
    ['Queso', 0, 2, [['Tybo', 900], ['Provolone', 1200], ['Cheddar', 1100]]],
    ['Verduras', 0, 0, [['Lechuga', 0], ['Tomate', 0], ['Cebolla morada', 0], ['Cebolla caramelizada', 600], ['Rúcula', 400], ['Morrón asado', 600]]],
    ['Salsas', 0, 3, [['Mayonesa', 0], ['Mostaza', 0], ['Alioli', 300], ['Chimichurri', 300], ['Criolla', 300], ['Barbacoa', 300]]],
    ['Extras', 0, 0, [['Huevo duro', 700], ['Aceitunas', 500], ['Papas pay', 500]]],
  ]
  const groups: Group[] = []
  const options: Option[] = []
  data.forEach(([name, min, max, opts], gi) => {
    const g = { id: uid(), shopId, name, minSelect: min, maxSelect: max, position: gi }
    groups.push(g)
    opts.forEach(([n, price], oi) =>
      options.push({ id: uid(), shopId, groupId: g.id, name: n, price, available: true, position: oi }),
    )
  })
  const ids = (...names: string[]) => names.map((n) => options.find((o) => o.name === n)!.id)
  const presetData: [string, string, string[]][] = [
    ['Jamón y queso', 'El de siempre: jamón cocido, tybo y mayo en pan francés.', ids('Francés', 'Jamón cocido', 'Tybo', 'Mayonesa')],
    ['Salame y queso', 'Salame, provolone y un toque de chimichurri.', ids('Francés', 'Salame', 'Provolone', 'Chimichurri')],
    ['Picada en pan', 'Jamón crudo, salame y bondiola con provolone, rúcula y alioli.', ids('Ciabatta', 'Jamón crudo', 'Salame', 'Bondiola', 'Provolone', 'Rúcula', 'Alioli')],
    ['Crudo y rúcula', 'Jamón crudo, rúcula y alioli en ciabatta.', ids('Ciabatta', 'Jamón crudo', 'Rúcula', 'Alioli')],
  ]
  const presets: Preset[] = presetData.map(([name, description, optionIds], i) => ({
    id: uid(), shopId, name, description, optionIds, available: true, position: i,
  }))
  const productData: [string, number][] = [
    ['Papas fritas', 4000], ['Gaseosa 500 ml', 2500], ['Agua 500 ml', 2000], ['Cerveza lata', 3500],
  ]
  const products: Product[] = productData.map(([name, price], i) => ({
    id: uid(), shopId, name, price, available: true, position: i,
  }))
  const pid = (name: string) => products.find((p) => p.name === name)!.id
  const preset = (name: string) => presets.find((p) => p.name === name)!.id
  const comboData: [string, string, string, string[], number][] = [
    ['Combo Jamón y queso', 'Jamón y queso + papas + gaseosa', 'Jamón y queso', ['Papas fritas', 'Gaseosa 500 ml'], 10900],
    ['Combo Picada', 'Picada en pan + papas + cerveza', 'Picada en pan', ['Papas fritas', 'Cerveza lata'], 17900],
  ]
  const combos: Combo[] = comboData.map(([name, description, p, prods, price], i) => ({
    id: uid(), shopId, name, description, presetId: preset(p), productIds: prods.map(pid), price, available: true, position: i,
  }))
  return { groups, options, presets, products, combos }
}
