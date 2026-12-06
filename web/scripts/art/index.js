import { picture } from './raster.js';
// One entry point for every "picture" shown in the DOM UI (cards, rewards, book, map).
// Ids are prefixed by family; anything unprefixed is a learning picture (pictures.js).
//
//   ingredient.<id>  container.<id>  cooktool.<cut|mix|cook>   food.js
//   dish.<container>.<a+b+c>.<steps|->                         food.js (on a plate)
//   sticker.<id>     sticker-slot                              stickers.js
//   outfit.<slot>.<id>   npc.<id>   player                     characters.js
//   prop.<kind>[.<variant>]                                    environment.js, fitted to the box
//   group.<obj>.<n>                                            pictures.js paintGroup
//   anything else (balloon.red, animal.cow, …)                 pictures.js

import { paintIngredient, paintContainer, paintTool, paintDish } from './food.js';
import { paintSticker, paintStickerSlot, paintIllustration } from './stickers.js';
import { paintLearningPicture, paintGroup } from './pictures.js';
import { paintOutfitIcon, paintPortrait } from './characters.js';
import { PROP_ART, paintProp, paintFarmAnimal } from './environment.js';

export { paintIllustration };

export function paintPicture(ctx, id, size, extra) {
  if (id === 'animal.hen') {
    ctx.save(); ctx.translate(size * .53, size * .74); ctx.scale(size / 43, size / 43);
    paintFarmAnimal(ctx, 'hen'); ctx.restore();
    return;
  }
  if (!id.startsWith('npc.') && picture(ctx,id,size)) return;
  const dot = id.indexOf('.');
  const family = dot < 0 ? id : id.slice(0, dot);
  const rest = dot < 0 ? '' : id.slice(dot + 1);
  switch (family) {
    case 'ingredient': return paintIngredient(ctx, rest, size);
    case 'container': return paintContainer(ctx, rest, size);
    case 'cooktool': return paintTool(ctx, rest, size);
    case 'dish': {
      const [container, ings, steps] = rest.split('.');
      return paintDish(ctx, container, ings && ings !== '-' ? ings.split('+') : [], steps && steps !== '-' ? steps.split('+') : [], size, { plate: true });
    }
    case 'sticker': return paintSticker(ctx, rest, size);
    case 'sticker-slot': return paintStickerSlot(ctx, size);
    case 'outfit': {
      const [slot, item] = rest.split('.');
      return paintOutfitIcon(ctx, slot, item, size);
    }
    case 'npc': return paintPortrait(ctx, rest, size);
    case 'player': return paintPortrait(ctx, 'player', size, extra);
    case 'prop': {
      const [kind, variant = ''] = rest.split('.');
      const art = PROP_ART[kind];
      if (!art) return;
      const k = (size * 0.9) / Math.max(art.w, art.h);
      ctx.save();
      ctx.translate(size / 2 - (art.w / 2 - art.ax) * k, size / 2 + (art.ay - art.h / 2) * k);
      ctx.scale(k, k);
      paintProp(ctx, kind, variant, 0, 0);
      ctx.restore();
      return;
    }
    case 'group': {
      const parts = rest.split('.');
      return paintGroup(ctx, 'obj.' + parts[0], +parts[1], size);
    }
    default: return paintLearningPicture(ctx, id, size);
  }
}

/** `container ingredients steps` (core format) → dish picture id. */
export function dishId(desc) {
  const [c, ings, steps] = desc.split(' ');
  return `dish.${c}.${ings === '-' ? '-' : ings.split(',').join('+')}.${steps === '-' ? '-' : steps.split(',').join('+')}`;
}
