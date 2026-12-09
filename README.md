# Mato 3D

Kolmiulotteinen matopeli selaimeen. Mato syö hehkuvia palloja, kasvaa ja väistää kristalliesteitä ja omaa häntäänsä. Pelitiloja on kaksi, tasainen lauta ja kuution pinta, ja tila valitaan päävalikosta. Peli toimii puhelimella pyyhkäisemällä ja tietokoneella näppäimistöllä.

Peliä voi pelata osoitteessa https://markomanninen.github.io/3dmato/.

## Pelitilat

| Tila | Kenttä | Erityistä |
| --- | --- | --- |
| Lauta | 20 × 20 ruudun tasainen lauta, jota seinät rajaavat | Seinän aukot tasoilla kaksi ja neljä, portaalipari tasolta kolme alkaen |
| Kuutio | Kuution kuusi sivua, joista jokaisella on 8 × 8 ruutua | Mato kulkee reunan yli seuraavalle sivulle, kamera kääntyy mukana ja ruoasta nousee valosäde, joka näkyy kuution takaa |

Kummallakin tilalla on oma ennätyksensä.

## Ominaisuudet

- Three.js piirtää laudan, madon, hehkun, hiukkaspurskeet ja kameran tärähdykset.
- Mato hyppää yhden ruudun yli esteen tai oman häntänsä. Hyppyjä on rajallinen varasto, joka täyttyy tasoista ja bonuksista.
- Laudalla tasoilla kaksi ja neljä seiniin aukeaa aukkopari, josta pääsee vastakkaiselle reunalle.
- Laudalla tasolla kolme ilmestyy portaalipari, joka vie madon parin viereen samaan suuntaan.
- Kuvakulmaa voi kääntää, kallistaa ja lähentää, ja ohjaus seuraa käännettyä näkymää.
- Päävalikon takana mato pelaa itsekseen.
- Musiikki ja tehosteet syntyvät selaimessa syntetisaattorilla, ja ne voi korvata omilla äänitiedostoilla.

## Ohjaus

| Toiminto | Puhelin | Tietokone |
| --- | --- | --- |
| Kääntyminen | Pyyhkäisy | Nuolet tai WASD |
| Hyppy | Napautus | Välilyönti |
| Tauko | Tauko-painike | P tai Esc |
| Lähennys | Nipistys | Hiiren rulla |
| Kuvakulman kääntö ja kallistus | Kaksi sormea | Hiiren oikea painike, Q ja E |

## Käynnistys

```
npm install
npm run dev
```

Puhelimella peliin pääsee samasta verkosta komennolla `npm run dev -- --host`. Julkaisuversio syntyy kansioon `dist` komennolla `npm run build`.

## Omat äänet

Kansioon [src/audio-files](src/audio-files/) pudotettu äänitiedosto korvaa samannimisen syntetisoidun äänen ilman koodimuutoksia. Nimet, soittohetket ja sopivat kestot ovat kansion [README-tiedostossa](src/audio-files/README.md).

## Testit

Laudan säännöt ovat tiedostossa [src/logic.js](src/logic.js) ja kuution säännöt tiedostossa [src/cube.js](src/cube.js) erillään grafiikasta ja äänestä, ja niiden testit ajetaan komennolla `npm test`.

Push-koukku ajaa testit ja käännöksen Docker-kontissa työnnettävän commitin puhtaasta viennistä. Koukku otetaan käyttöön kerran komennolla `git config core.hooksPath .githooks`, ja saman tarkistuksen voi ajaa käsin komennolla `scripts/test.sh`.

## Julkaisu

Työnkulku [pages.yml](.github/workflows/pages.yml) kääntää pelin ja julkaisee sen GitHub Pagesiin, kun pelin koodi muuttuu `main`-haarassa.

## Lisenssi

Peli on julkaistu MIT-lisenssillä, jonka teksti on tiedostossa [LICENSE](LICENSE).
