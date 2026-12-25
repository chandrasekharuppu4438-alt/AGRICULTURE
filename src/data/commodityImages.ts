import bengalGramImg from '../assets/images/crops/bengal_gram.svg';
import blackGramImg from '../assets/images/crops/black_gram.svg';
import cottonImg from '../assets/images/crops/cotton.svg';
import dryChilliImg from '../assets/images/crops/dry_chilli.svg';
import greenGramImg from '../assets/images/crops/green_gram.svg';
import groundnutImg from '../assets/images/crops/groundnut.svg';
import jaggeryImg from '../assets/images/crops/jaggery.jpg';
import maizeImg from '../assets/images/crops/maize.svg';
import mangoImg from '../assets/images/crops/mango.svg';
import onionImg from '../assets/images/crops/onion.jpg';
import paddyImg from '../assets/images/crops/paddy.svg';
import redGramImg from '../assets/images/crops/red_gram.svg';
import tomatoImg from '../assets/images/crops/tomato.jpg';
import turmericImg from '../assets/images/crops/turmeric.svg';
import heroFallbackImg from '../assets/images/hero_ap_ts_agriculture_1798051120907.jpg';

export const COMMODITY_IMAGES: Record<string, string> = {
  dry_chilli: dryChilliImg,
  tomato: tomatoImg,
  onion: onionImg,
  paddy: paddyImg,
  maize: maizeImg,
  cotton: cottonImg,
  turmeric: turmericImg,
  red_gram: redGramImg,
  bengal_gram: bengalGramImg,
  groundnut: groundnutImg,
  black_gram: blackGramImg,
  green_gram: greenGramImg,
  jaggery: jaggeryImg,
  mango: mangoImg,
};

export function getCommodityImage(commodityId: string): string {
  return COMMODITY_IMAGES[commodityId] || heroFallbackImg;
}
