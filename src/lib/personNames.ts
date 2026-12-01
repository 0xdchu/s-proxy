// Local-style name suggestions for the "Add profile" form (manual mode).
//
// Scope: only the countries that exist in Surfshark's own list (100 codes, read from
// Surfshark.app/Contents/Resources/clusters.json on 2026-12-01). A country that is not mapped
// below gets NO suggestions (the name field still works); there is deliberately no generic fallback.
//
// Each country maps to one or more naming cultures. A culture carries the rules that matter for a
// believable name: word order, two-surname systems, patronymics, "bin/binti" and "a/l, a/p",
// gender-inflected surnames, Vietnamese family-middle-given. Names are made-up combinations of
// common given names and surnames, never real people. Non-Latin scripts are romanised the way the
// country writes its name in English. Pure module: no DOM, no state, no dependencies.

type Pair = [masculine: string, feminine: string];
type Surname = string | Pair;
type Gender = "m" | "f";

type Kind =
  | "gf" // Given Family
  | "fg" // Family Given
  | "g2" // Given + two distinct surnames (Spain, Latin America, Portugal, Brazil, Philippines, Andorra)
  | "vi" // Family + Middle + Given
  | "ua" // Given + Patronymic + Surname
  | "gff" // Given + Father's given name + Family (Arabic)
  | "bin" // Given + bin/binti + Father's given name (Malay)
  | "al"; // Given + a/l or a/p + Father's given name (Malaysian Indian)

interface Culture {
  kind: Kind;
  m: string[];
  f: string[];
  /** Surnames; a [masculine, feminine] pair is used where the surname changes with gender. */
  s: Surname[];
  /** Vietnamese middle names by gender. */
  mid?: { m: string[]; f: string[] };
  /** Ukrainian patronymics [masculine, feminine]. */
  pat?: Pair[];
  /** Father's given names for "bin" / "al". */
  fa?: string[];
  /** Words between the given name and the father's name: [son, daughter]. Defaults per kind. */
  lab?: Pair;
}

/** "a, b, c" -> ["a","b","c"] */
const L = (csv: string): string[] => csv.split(",").map((x) => x.trim()).filter(Boolean);
/** "Kowalski/Kowalska, Nowak/Nowak" -> [["Kowalski","Kowalska"],["Nowak","Nowak"]] */
const P = (csv: string): Pair[] =>
  L(csv).map((x) => {
    const [a, b] = x.split("/");
    return [a, b ?? a] as Pair;
  });

// Shared pools (a language is reused by several countries).
const ES_M = L("José, Juan, Carlos, Luis, Miguel, Javier, Diego, Andrés, Alejandro, Fernando, Pablo, Sergio");
const ES_F = L("María, Carmen, Laura, Lucía, Ana, Sofía, Paula, Elena, Marta, Isabel, Daniela, Valentina");
const ES_S = L(
  "García, Rodríguez, Martínez, López, González, Hernández, Pérez, Sánchez, Ramírez, Torres, Flores, Díaz, Morales, Vargas, Castillo, Romero, Ruiz, Jiménez, Gómez, Rojas"
);
const EN_M = L("James, Michael, William, Daniel, Thomas, Ryan, Benjamin, Andrew, Joshua, Samuel, Matthew, Edward");
const EN_F = L("Emily, Sarah, Olivia, Hannah, Jessica, Megan, Rachel, Charlotte, Laura, Grace, Amelia, Lucy");
const HK_M = L("Chi-ming, Wing-kit, Ka-fai, Kwok-wai, Tak-wah, Siu-ming, Chun-yin, Ho-yin");
const HK_F = L("Mei-ling, Siu-fong, Wing-yan, Ka-yan, Suk-yee, Hoi-ting, Man-yee, Sze-wing");
const SR_M = L("Marko, Nikola, Stefan, Milan, Luka, Aleksandar, Nemanja, Dušan");
const SR_F = L("Jelena, Milica, Ana, Marija, Ivana, Jovana, Tamara, Teodora");
const FR_M = L("Lucas, Hugo, Louis, Thomas, Nicolas, Antoine, Julien, Mathieu, Pierre, Alexandre");
const FR_F = L("Camille, Léa, Chloé, Manon, Emma, Marie, Claire, Juliette, Élodie, Sophie");
const DE_M = L("Lukas, Felix, Jonas, Maximilian, Tobias, Stefan, Florian, Matthias, Sebastian, Jan");
const DE_F = L("Anna, Julia, Lena, Katharina, Sophie, Laura, Hannah, Marie, Lisa, Sabine");
const MS_M = L("Ahmad, Muhammad Hafiz, Faiz, Aiman, Amir, Farid, Zulkifli, Hakim, Syafiq");
const MS_F = L("Nurul Aisyah, Siti Aminah, Nur Syafiqah, Aina, Farah, Nadia, Aisyah, Siti Hajar");
const MS_FA = L("Abdullah, Hassan, Ismail, Yusof, Ibrahim, Osman, Ahmad, Hamid");
const IT_M = L("Marco, Luca, Giuseppe, Alessandro, Andrea, Matteo, Francesco, Davide, Giovanni, Stefano");
const IT_F = L("Giulia, Francesca, Chiara, Sara, Martina, Elena, Valentina, Alessia, Federica, Anna");
const ZC_M = L("Wei Jie, Jun Hao, Kah Meng, Zhi Xiang, Yong Sheng, Kok Wai, Boon Kiat, Jia Wei");
const ZC_F = L("Mei Ling, Xin Yi, Li Ying, Siew Ling, Jia Hui, Pei San, Yee Mun, Hui Min");
const TA_M = L("Kumar, Rajesh, Suresh, Vijay, Ganesh, Murugan, Siva, Prakash");
const TA_F = L("Priya, Kavitha, Devi, Anjali, Malini, Sangeetha, Revathi, Lakshmi");
const TA_FA = L("Raju, Muthu, Krishnan, Subramaniam, Ramasamy, Kumaran, Arumugam, Selvam");
const ZC_S = L("Tan, Lim, Lee, Ng, Wong, Chong, Lau, Teo, Goh, Yap, Chan, Ong");

const CULTURES: Record<string, Culture> = {
  // ---------- English-speaking ----------
  en: {
    kind: "gf",
    m: EN_M,
    f: EN_F,
    s: L("Smith, Johnson, Williams, Brown, Taylor, Anderson, Miller, Wilson, Moore, Clark, Walker, Hughes, Mitchell, Turner"),
  },
  ie: {
    kind: "gf",
    m: L("Seán, Conor, Cian, Liam, Patrick, Declan, Eoin, Darragh"),
    f: L("Aoife, Niamh, Siobhán, Ciara, Orla, Róisín, Sinéad, Grace"),
    s: L("Murphy, Kelly, O'Brien, Ryan, Walsh, O'Sullivan, Byrne, McCarthy, Doyle, Gallagher, O'Connor, Brennan"),
  },
  im: {
    kind: "gf",
    m: EN_M,
    f: EN_F,
    s: L("Quayle, Kneen, Corlett, Cannell, Callister, Quirk, Kewley, Cain, Kermode, Kinrade, Christian, Kelly"),
  },
  mt: {
    kind: "gf",
    m: L("Joseph, Mario, Charles, Mark, Kurt, Luke, Matthew, Carmel"),
    f: L("Maria, Rita, Josette, Marthese, Claire, Karen, Lara, Rebecca"),
    s: L("Borg, Camilleri, Vella, Farrugia, Zammit, Galea, Micallef, Grech, Attard, Spiteri, Azzopardi, Sciberras"),
  },
  // ---------- Spanish / Catalan / Portuguese ----------
  es2: { kind: "g2", m: ES_M, f: ES_F, s: ES_S }, // Spain, Mexico, Colombia, Peru, Chile, Uruguay, ...: given + father's + mother's surname
  es1: { kind: "gf", m: ES_M, f: ES_F, s: ES_S }, // Argentina: one surname in everyday use
  ca: {
    kind: "g2",
    m: L("Joan, Josep, Marc, Pau, Jordi, Xavier, Albert, Oriol"),
    f: L("Maria, Núria, Laia, Montserrat, Marta, Anna, Meritxell, Cristina"),
    s: L("Casal, Martí, Pujol, Font, Riba, Vila, Ferrer, Armengol, Areny, Cairat, Rossell, Moles"),
  },
  pt: {
    kind: "g2",
    m: L("João, Pedro, Tiago, Rui, Miguel, Gonçalo, André, Luís, Rafael, Bruno"),
    f: L("Maria, Ana, Inês, Beatriz, Catarina, Sofia, Marta, Joana, Mariana, Teresa"),
    s: L("Silva, Santos, Ferreira, Pereira, Oliveira, Costa, Rodrigues, Martins, Sousa, Fernandes, Gonçalves, Gomes, Lopes, Marques, Alves, Almeida, Ribeiro, Carvalho"),
  },
  br: {
    kind: "g2",
    m: L("Lucas, Gabriel, Matheus, Felipe, Rafael, Gustavo, Thiago, Eduardo, Bruno, Rodrigo"),
    f: L("Júlia, Larissa, Camila, Fernanda, Beatriz, Letícia, Amanda, Mariana, Juliana, Gabriela"),
    s: L("Silva, Santos, Oliveira, Souza, Lima, Pereira, Ferreira, Costa, Rodrigues, Almeida, Nascimento, Araújo, Barbosa, Cardoso, Ribeiro, Carvalho"),
  },
  // ---------- Germanic / Dutch / French / Italian ----------
  de: {
    kind: "gf",
    m: DE_M,
    f: DE_F,
    s: L("Müller, Schmidt, Schneider, Fischer, Weber, Meyer, Wagner, Becker, Hoffmann, Schulz, Koch, Bauer, Richter, Klein, Wolf"),
  },
  at: {
    kind: "gf",
    m: DE_M,
    f: DE_F,
    s: L("Gruber, Huber, Bauer, Wagner, Pichler, Steiner, Moser, Mayer, Hofer, Leitner, Berger, Fuchs"),
  },
  ch: {
    kind: "gf",
    m: DE_M,
    f: DE_F,
    s: L("Müller, Meier, Schmid, Keller, Weber, Huber, Schneider, Steiner, Fischer, Gerber, Brunner, Baumann, Frei, Zimmermann"),
  },
  li: {
    kind: "gf",
    m: DE_M,
    f: DE_F,
    s: L("Frick, Ospelt, Büchel, Hasler, Marxer, Beck, Kaiser, Meier, Oehri, Wohlwend, Schädler, Batliner"),
  },
  lu: {
    kind: "gf",
    m: L("Marc, Jean, Paul, Luc, Pit, Claude, Guy, Romain"),
    f: L("Marie, Anne, Nathalie, Sandra, Carine, Josiane, Michèle, Christine"),
    s: L("Schmit, Müller, Weber, Hoffmann, Wagner, Thill, Schmitz, Reuter, Kremer, Klein, Muller, Faber"),
  },
  nl: {
    kind: "gf",
    m: L("Daan, Sem, Lars, Jeroen, Bram, Thijs, Ruben, Sander, Joost, Niels"),
    f: L("Sanne, Lotte, Fleur, Eva, Anouk, Femke, Iris, Marieke, Lieke, Roos"),
    s: L("de Jong, Jansen, de Vries, van den Berg, van Dijk, Bakker, Janssen, Visser, Smit, Meijer, de Boer, Mulder, de Groot, Bos, Vos"),
  },
  nl_be: {
    kind: "gf",
    m: L("Jan, Pieter, Wim, Bart, Dirk, Koen, Tom, Stijn"),
    f: L("An, Els, Katrien, Lien, Griet, Ine, Sofie, Hilde"),
    s: L("Peeters, Janssens, Maes, Jacobs, Mertens, Willems, Claes, Goossens, Wouters, De Smet, Vermeulen, Van den Broeck"),
  },
  fr_be: {
    kind: "gf",
    m: FR_M,
    f: FR_F,
    s: L("Dubois, Lambert, Dupont, Dumont, Lejeune, Lemaire, Mathieu, Leclercq, Collard, Maréchal, Hubert, Henry"),
  },
  fr: {
    kind: "gf",
    m: FR_M,
    f: FR_F,
    s: L("Martin, Bernard, Dubois, Thomas, Robert, Richard, Petit, Durand, Leroy, Moreau, Simon, Laurent, Lefebvre, Michel, Garnier, Rousseau"),
  },
  it: {
    kind: "gf",
    m: IT_M,
    f: IT_F,
    s: L("Rossi, Russo, Ferrari, Esposito, Bianchi, Romano, Colombo, Ricci, Marino, Greco, Bruno, Gallo, Conti, Fontana, Costa, Giordano"),
  },
  // ---------- Nordic ----------
  sv: {
    kind: "gf",
    m: L("Erik, Lars, Johan, Anders, Karl, Oskar, Mikael, Nils, Fredrik, Viktor"),
    f: L("Anna, Emma, Maria, Karin, Sofia, Elin, Ida, Linnea, Sara, Maja"),
    s: L("Andersson, Johansson, Karlsson, Nilsson, Eriksson, Larsson, Olsson, Persson, Svensson, Gustafsson, Pettersson, Jonsson, Lindberg, Lindström"),
  },
  no: {
    kind: "gf",
    m: L("Ola, Jonas, Henrik, Magnus, Sander, Kristian, Andreas, Lars"),
    f: L("Ingrid, Emilie, Nora, Sara, Maria, Silje, Ida, Thea"),
    s: L("Hansen, Johansen, Olsen, Larsen, Andersen, Pedersen, Nilsen, Kristiansen, Jensen, Karlsen, Berg, Haugen, Eriksen, Dahl"),
  },
  da: {
    kind: "gf",
    m: L("Mads, Søren, Anders, Jesper, Rasmus, Frederik, Mikkel, Kasper"),
    f: L("Mette, Camilla, Sofie, Line, Louise, Emilie, Maria, Ida"),
    s: L("Nielsen, Jensen, Hansen, Pedersen, Andersen, Christensen, Larsen, Sørensen, Rasmussen, Jørgensen, Petersen, Madsen, Kristensen, Olsen"),
  },
  fi: {
    kind: "gf",
    m: L("Mikko, Juha, Jari, Antti, Timo, Ville, Teemu, Janne"),
    f: L("Aino, Maria, Laura, Sanna, Johanna, Emilia, Tiina, Katja"),
    s: L("Korhonen, Virtanen, Mäkinen, Nieminen, Mäkelä, Hämäläinen, Laine, Heikkinen, Koskinen, Järvinen, Lehtonen, Salonen"),
  },
  // Iceland: patronymic surname, gendered (-son / -dóttir).
  is: {
    kind: "gf",
    m: L("Jón, Guðmundur, Gunnar, Sigurður, Einar, Ólafur, Kristján, Magnús"),
    f: L("Guðrún, Sigríður, Anna, Kristín, Helga, Margrét, Ragnheiður, Þórunn"),
    s: P(
      "Jónsson/Jónsdóttir, Gunnarsson/Gunnarsdóttir, Sigurðsson/Sigurðardóttir, Einarsson/Einarsdóttir, Ólafsson/Ólafsdóttir, Magnússon/Magnúsdóttir, Stefánsson/Stefánsdóttir, Björnsson/Björnsdóttir, Árnason/Árnadóttir, Guðmundsson/Guðmundsdóttir, Kristjánsson/Kristjánsdóttir, Haraldsson/Haraldsdóttir"
    ),
  },
  kl: {
    kind: "gf",
    m: L("Aqqaluk, Nuka, Inuk, Hans, Kuupik, Jens"),
    f: L("Nivi, Naja, Ivalo, Aviaja, Pipaluk, Julie"),
    s: L("Lynge, Kleist, Olsen, Berthelsen, Egede, Petersen, Hansen, Jensen, Kristiansen, Motzfeldt"),
  },
  // ---------- Central / Eastern Europe ----------
  pl: {
    kind: "gf",
    m: L("Jakub, Piotr, Tomasz, Michał, Marcin, Paweł, Krzysztof, Łukasz, Kamil, Wojciech"),
    f: L("Anna, Katarzyna, Agnieszka, Magdalena, Joanna, Monika, Ewa, Zofia, Karolina, Aleksandra"),
    s: P(
      "Kowalski/Kowalska, Nowak, Wiśniewski/Wiśniewska, Wójcik, Kamiński/Kamińska, Lewandowski/Lewandowska, Zieliński/Zielińska, Szymański/Szymańska, Woźniak, Dąbrowski/Dąbrowska, Kozłowski/Kozłowska, Jankowski/Jankowska, Mazur, Krawczyk"
    ),
  },
  cs: {
    kind: "gf",
    m: L("Jan, Petr, Tomáš, Martin, Jakub, Lukáš, Ondřej, David, Michal, Pavel"),
    f: L("Jana, Eva, Lucie, Petra, Tereza, Kateřina, Veronika, Markéta, Barbora, Lenka"),
    s: P(
      "Novák/Nováková, Svoboda/Svobodová, Novotný/Novotná, Dvořák/Dvořáková, Černý/Černá, Procházka/Procházková, Kučera/Kučerová, Veselý/Veselá, Horák/Horáková, Němec/Němcová, Pokorný/Pokorná"
    ),
  },
  sk: {
    kind: "gf",
    m: L("Peter, Martin, Ján, Marek, Juraj, Michal, Róbert, Matej"),
    f: L("Jana, Mária, Lucia, Katarína, Zuzana, Eva, Monika, Veronika"),
    s: P(
      "Horváth/Horváthová, Kováč/Kováčová, Varga/Vargová, Tóth/Tóthová, Nagy/Nagyová, Baláž/Balážová, Molnár/Molnárová, Šimko/Šimková, Novák/Nováková, Kollár/Kollárová"
    ),
  },
  hu: {
    kind: "fg",
    m: L("István, László, Gábor, Zoltán, Péter, Balázs, Tamás, Attila"),
    f: L("Katalin, Éva, Zsuzsanna, Anikó, Judit, Réka, Eszter, Ágnes"),
    s: L("Nagy, Kovács, Tóth, Szabó, Horváth, Varga, Kiss, Molnár, Németh, Farkas, Balogh, Papp"),
  },
  ro: {
    kind: "gf",
    m: L("Andrei, Mihai, Alexandru, Ionuț, Cătălin, Bogdan, Florin, Radu"),
    f: L("Maria, Elena, Ioana, Andreea, Alexandra, Cristina, Mihaela, Daniela"),
    s: L("Popescu, Ionescu, Popa, Radu, Dumitru, Stan, Stoica, Gheorghe, Constantin, Marin, Moldovan, Munteanu"),
  },
  md: {
    kind: "gf",
    m: L("Andrei, Mihai, Alexandru, Vasile, Ion, Sergiu, Victor, Dumitru"),
    f: L("Maria, Elena, Ana, Natalia, Tatiana, Irina, Viorica, Olga"),
    s: L("Rusu, Ciobanu, Cebotari, Lungu, Munteanu, Moraru, Țurcan, Sîrbu, Popa, Railean, Ceban, Cojocaru"),
  },
  // Ukraine: Given + patronymic + surname.
  ua: {
    kind: "ua",
    m: L("Oleksandr, Andrii, Serhii, Dmytro, Mykola, Taras, Volodymyr, Ihor"),
    f: L("Olena, Iryna, Oksana, Nataliia, Tetiana, Kateryna, Svitlana, Maryna"),
    s: L("Shevchenko, Kovalenko, Bondarenko, Boiko, Tkachenko, Kravchenko, Melnyk, Kovalchuk, Savchenko, Lysenko, Polishchuk, Moroz"),
    pat: P(
      "Oleksandrovych/Oleksandrivna, Petrovych/Petrivna, Ivanovych/Ivanivna, Mykolaiovych/Mykolaivna, Volodymyrovych/Volodymyrivna, Serhiiovych/Serhiivna, Andriiovych/Andriivna, Ihorovych/Ihorivna, Dmytrovych/Dmytrivna, Tarasovych/Tarasivna"
    ),
  },
  bg: {
    kind: "gf",
    m: L("Georgi, Ivan, Dimitar, Nikolay, Stoyan, Petar, Hristo, Krasimir"),
    f: L("Maria, Elena, Ivanka, Petya, Desislava, Radostina, Nadezhda, Yordanka"),
    s: P(
      "Ivanov/Ivanova, Georgiev/Georgieva, Dimitrov/Dimitrova, Petrov/Petrova, Nikolov/Nikolova, Stoyanov/Stoyanova, Todorov/Todorova, Angelov/Angelova, Kolev/Koleva, Hristov/Hristova"
    ),
  },
  sr: {
    kind: "gf",
    m: SR_M,
    f: SR_F,
    s: L("Jovanović, Petrović, Nikolić, Marković, Đorđević, Stojanović, Ilić, Stanković, Pavlović, Milošević, Popović, Kostić"),
  },
  me: {
    kind: "gf",
    m: SR_M,
    f: SR_F,
    s: L("Radulović, Perović, Vukčević, Đurović, Bošković, Marković, Popović, Ivanović, Vujović, Kovačević"),
  },
  hr: {
    kind: "gf",
    m: L("Ivan, Marko, Josip, Luka, Ante, Mate, Filip, Tomislav"),
    f: L("Ana, Marija, Ivana, Petra, Maja, Nikolina, Katarina, Martina"),
    s: L("Horvat, Kovačević, Babić, Marić, Jurić, Novak, Knežević, Vuković, Perić, Matić, Tomić, Pavlović"),
  },
  bs: {
    kind: "gf",
    m: L("Emir, Amar, Haris, Adnan, Kenan, Mirza, Armin, Tarik"),
    f: L("Amina, Emina, Lejla, Selma, Amra, Elma, Ajla, Aida"),
    s: L("Hodžić, Hadžić, Mehmedović, Delić, Begić, Kovačević, Husić, Ahmetović, Softić, Imamović"),
  },
  mk: {
    kind: "gf",
    m: L("Aleksandar, Stefan, Marko, Dimitar, Nikola, Goran, Filip, Vladimir"),
    f: L("Ana, Marija, Elena, Snezhana, Biljana, Violeta, Katerina, Mira"),
    s: P(
      "Petrovski/Petrovska, Stojanovski/Stojanovska, Ivanovski/Ivanovska, Nikolovski/Nikolovska, Dimitrovski/Dimitrovska, Jovanovski/Jovanovska, Trajkovski/Trajkovska, Georgievski/Georgievska"
    ),
  },
  sl: {
    kind: "gf",
    m: L("Luka, Matej, Jure, Rok, Matic, Anže, Žiga, Blaž"),
    f: L("Ana, Maja, Nina, Eva, Tjaša, Urška, Katja, Špela"),
    s: L("Novak, Horvat, Kovačič, Krajnc, Zupančič, Potočnik, Mlakar, Kos, Vidmar, Golob, Turk, Kralj"),
  },
  sq: {
    kind: "gf",
    m: L("Arben, Besnik, Erion, Gentian, Ardit, Fatmir, Dritan, Klodian"),
    f: L("Elira, Besa, Arta, Drita, Blerta, Ledia, Teuta, Mimoza"),
    s: L("Hoxha, Shehu, Dervishi, Prifti, Leka, Gjoka, Basha, Kola, Murati, Bushati"),
  },
  // Baltic: gendered surnames. Lithuanian shows the unmarried feminine form (-aitė/-ytė/-utė); a married woman would take -ienė.
  lt: {
    kind: "gf",
    m: L("Jonas, Tomas, Andrius, Mantas, Darius, Rokas, Paulius, Gintaras"),
    f: L("Rūta, Giedrė, Gabija, Ieva, Eglė, Aistė, Jurgita, Laura"),
    s: P(
      "Kazlauskas/Kazlauskaitė, Petrauskas/Petrauskaitė, Jankauskas/Jankauskaitė, Stankevičius/Stankevičiūtė, Vasiliauskas/Vasiliauskaitė, Žukauskas/Žukauskaitė, Butkus/Butkutė, Paulauskas/Paulauskaitė, Kavaliauskas/Kavaliauskaitė, Navickas/Navickaitė"
    ),
  },
  lv: {
    kind: "gf",
    m: L("Jānis, Andris, Māris, Kristaps, Edgars, Aigars, Raimonds, Artūrs"),
    f: L("Anna, Līga, Ieva, Laura, Inese, Zane, Dace, Baiba"),
    s: P(
      "Bērziņš/Bērziņa, Kalniņš/Kalniņa, Ozols/Ozola, Jansons/Jansone, Krūmiņš/Krūmiņa, Liepiņš/Liepiņa, Ozoliņš/Ozoliņa, Vītols/Vītola, Balodis/Balode, Eglītis/Eglīte"
    ),
  },
  et: {
    kind: "gf",
    m: L("Mart, Andres, Tõnu, Jaan, Kristjan, Marek, Rein, Priit"),
    f: L("Kadri, Liis, Katrin, Maarja, Triin, Merike, Kaja, Anu"),
    s: L("Tamm, Saar, Sepp, Mägi, Kask, Kukk, Rebane, Ilves, Pärn, Koppel, Lepik, Oja"),
  },
  // ---------- Greek / Turkish / Caucasus / Central Asia ----------
  el: {
    kind: "gf",
    m: L("Giorgos, Dimitris, Nikos, Konstantinos, Ioannis, Panagiotis, Christos, Vasilis"),
    f: L("Maria, Eleni, Katerina, Sofia, Georgia, Dimitra, Ioanna, Anastasia"),
    s: P(
      "Papadopoulos/Papadopoulou, Georgiou, Nikolaidis/Nikolaidou, Dimitriou, Konstantinidis/Konstantinidou, Ioannou, Antoniou, Karagiannis/Karagianni, Vasileiou, Alexiou, Makris/Makri, Pappas/Pappa"
    ),
  },
  cy: {
    kind: "gf",
    m: L("Andreas, Panayiotis, Charalambos, Michalis, Costas, Nicos, Stavros, Marios"),
    f: L("Maria, Eleni, Androulla, Georgia, Despina, Elena, Christina, Anna"),
    s: L("Charalambous, Christodoulou, Savva, Ioannou, Georgiou, Constantinou, Panayiotou, Hadjipetrou, Nicolaou, Antoniou, Demetriou, Kyriakou"),
  },
  tr: {
    kind: "gf",
    m: L("Mehmet, Mustafa, Ahmet, Emre, Burak, Murat, Hakan, Can"),
    f: L("Ayşe, Fatma, Elif, Zeynep, Merve, Seda, Esra, Derya"),
    s: L("Yılmaz, Kaya, Demir, Şahin, Çelik, Yıldız, Öztürk, Aydın, Arslan, Doğan, Kılıç, Aslan"),
  },
  ka: {
    kind: "gf",
    m: L("Giorgi, Davit, Nikoloz, Levan, Irakli, Zurab, Lasha, Tornike"),
    f: L("Nino, Mariam, Ana, Tamar, Ketevan, Nana, Salome, Eka"),
    s: L("Beridze, Kapanadze, Gelashvili, Maisuradze, Lomidze, Giorgadze, Khutsishvili, Chkheidze, Janelidze, Tsiklauri"),
  },
  hy: {
    kind: "gf",
    m: L("Armen, Arman, Hayk, Davit, Narek, Tigran, Gor, Artur"),
    f: L("Anahit, Mariam, Narine, Lilit, Satenik, Ani, Hasmik, Nare"),
    s: L("Hakobyan, Sargsyan, Petrosyan, Grigoryan, Harutyunyan, Avetisyan, Khachatryan, Gevorgyan, Hovhannisyan, Mkrtchyan"),
  },
  az: {
    kind: "gf",
    m: L("Elvin, Rashad, Farid, Orkhan, Tural, Kamran, Vugar, Elchin"),
    f: L("Aysel, Gunel, Leyla, Nigar, Sevinj, Aynur, Narmin, Lala"),
    s: P(
      "Mammadov/Mammadova, Hasanov/Hasanova, Huseynov/Huseynova, Guliyev/Guliyeva, Ismayilov/Ismayilova, Abdullayev/Abdullayeva, Ahmadov/Ahmadova, Rzayev/Rzayeva"
    ),
  },
  kk: {
    kind: "gf",
    m: L("Aidos, Nurlan, Bauyrzhan, Yerlan, Daulet, Askar, Timur, Marat"),
    f: L("Aigerim, Dana, Madina, Aliya, Zhanar, Gulnara, Saule, Assel"),
    s: P(
      "Suleimenov/Suleimenova, Akhmetov/Akhmetova, Kasymov/Kasymova, Zhumabayev/Zhumabayeva, Omarov/Omarova, Serikbayev/Serikbayeva, Tursynov/Tursynova, Nurgaliyev/Nurgaliyeva"
    ),
  },
  uz: {
    kind: "gf",
    m: L("Jasur, Rustam, Dilshod, Sardor, Bekzod, Otabek, Azizbek, Timur"),
    f: L("Dilnoza, Malika, Nilufar, Zilola, Madina, Gulnora, Shahnoza, Nodira"),
    s: P(
      "Karimov/Karimova, Rakhimov/Rakhimova, Yusupov/Yusupova, Abdullayev/Abdullayeva, Ismoilov/Ismoilova, Tursunov/Tursunova, Saidov/Saidova, Normatov/Normatova"
    ),
  },
  // Mongolia: father's name (genitive) comes first, then the given name.
  mn: {
    kind: "fg",
    m: L("Bat-Erdene, Temuulen, Ganzorig, Enkhbat, Munkhbat, Tuvshin, Bayarsaikhan, Ariunbold"),
    f: L("Oyunchimeg, Narantsetseg, Saran, Anu, Enkhjargal, Solongo, Tsetsegmaa, Altantsetseg"),
    s: L("Ochirbatyn, Sükhbaataryn, Ganbaataryn, Batbayaryn, Erdeniin, Tsakhiagiin, Dorjiin, Boldyn"),
  },
  // ---------- Middle East / North Africa ----------
  sa: {
    kind: "gff",
    m: L("Mohammed, Abdullah, Khalid, Faisal, Saud, Fahad, Salman, Omar, Ahmed, Turki"),
    f: L("Fatima, Noura, Maryam, Latifa, Reem, Hessa, Sara, Aisha"),
    s: L("Al-Harbi, Al-Qahtani, Al-Otaibi, Al-Ghamdi, Al-Zahrani, Al-Dosari, Al-Mutairi, Al-Shehri, Al-Anazi, Al-Subaie"),
  },
  ae: {
    kind: "gff",
    m: L("Mohammed, Abdullah, Khalid, Rashid, Saeed, Hamad, Sultan, Omar, Ahmed, Humaid"),
    f: L("Fatima, Noura, Maryam, Latifa, Reem, Hessa, Mariam, Aisha"),
    s: L("Al-Mansouri, Al-Nuaimi, Al-Shamsi, Al-Suwaidi, Al-Falasi, Al-Ketbi, Al-Marri, Al-Dhaheri, Al-Mazrouei, Al-Muhairi"),
  },
  eg: {
    kind: "gff",
    m: L("Ahmed, Mohamed, Mahmoud, Mostafa, Hassan, Ibrahim, Khaled, Amr, Tarek, Karim"),
    f: L("Fatma, Mona, Heba, Nour, Salma, Dina, Rania, Aya, Yasmine, Mariam"),
    s: L("Hassan, Ali, Ibrahim, Abdelrahman, Mahmoud, Salem, Farouk, Soliman, Youssef, Mansour, Elsayed, Abdelaziz"),
  },
  mag: {
    kind: "gf",
    m: L("Youssef, Karim, Mehdi, Amine, Yassine, Walid, Rachid, Samir"),
    f: L("Amina, Samira, Nadia, Imane, Salma, Khadija, Leila, Soumia"),
    s: L("Benali, Bennani, Alaoui, Idrissi, Tazi, Amrani, Benkhaled, Boudiaf, Mansouri, Cherif, Haddad, Belkacem"),
  },
  he: {
    kind: "gf",
    m: L("Noam, Yossi, Itay, Eitan, Daniel, Omer, Guy, Amit"),
    f: L("Noa, Maya, Shira, Yael, Tamar, Michal, Dana, Lior"),
    s: L("Cohen, Levi, Mizrahi, Peretz, Biton, Dahan, Avraham, Friedman, Katz, Shapira, Azoulay, Golan"),
  },
  // ---------- South Asia ----------
  // India is mixed: the three pools below follow region (north, south, east/Bengali).
  in_n: {
    kind: "gf",
    m: L("Aarav, Rohan, Vikram, Arjun, Rahul, Sandeep, Amit, Rajesh, Ankit, Manish"),
    f: L("Priya, Ananya, Neha, Pooja, Anjali, Sneha, Kavita, Ritu, Meera, Nisha"),
    s: L("Sharma, Gupta, Singh, Verma, Joshi, Mehta, Kumar, Chopra, Patel, Agarwal, Yadav, Kapoor"),
  },
  in_s: {
    kind: "gf",
    m: L("Karthik, Venkatesh, Arun, Suresh, Ramesh, Srinivas, Vijay, Naveen"),
    f: L("Lakshmi, Divya, Kavya, Meena, Priya, Anitha, Deepa, Swathi"),
    s: L("Reddy, Iyer, Nair, Rao, Naidu, Menon, Pillai, Krishnan, Subramanian, Raman, Iyengar, Shetty"),
  },
  in_e: {
    kind: "gf",
    m: L("Sourav, Arnab, Debashis, Subhajit, Rajib, Partha, Anirban, Sandip"),
    f: L("Sneha, Moumita, Ritika, Shreya, Priyanka, Mousumi, Tanushree, Sudipta"),
    s: L("Banerjee, Chatterjee, Mukherjee, Das, Ghosh, Bose, Sen, Dutta, Roy, Chakraborty, Bhattacharya, Saha"),
  },
  pk: {
    kind: "gf",
    m: L("Muhammad Ali, Ahmed, Usman, Bilal, Hamza, Imran, Faisal, Asad, Kamran, Zeeshan"),
    f: L("Ayesha, Fatima, Sana, Hina, Maryam, Zainab, Nida, Sadia, Amna, Iqra"),
    s: L("Khan, Ahmed, Malik, Hussain, Sheikh, Qureshi, Chaudhry, Butt, Raza, Siddiqui, Ansari, Mirza"),
  },
  bn: {
    kind: "gf",
    m: L("Rafiq, Tanvir, Mahbub, Imran, Shakib, Rakib, Nasir, Sabbir"),
    f: L("Fatema, Nusrat, Farhana, Sharmin, Rumana, Nasrin, Jannat, Tania"),
    s: L("Hossain, Rahman, Islam, Chowdhury, Uddin, Sarker, Mondal, Biswas, Siddique, Karim"),
  },
  lk: {
    kind: "gf",
    m: L("Nuwan, Kasun, Chaminda, Dilshan, Lasith, Sanath, Ruwan, Thilina"),
    f: L("Nimali, Dilini, Chathuri, Sanduni, Kumari, Anushka, Hansika, Ishara"),
    s: L("Perera, Fernando, Silva, De Silva, Jayawardena, Wickramasinghe, Gunasekara, Bandara, Dissanayake, Senanayake, Weerasinghe, Samaranayake"),
  },
  np: {
    kind: "gf",
    m: L("Ramesh, Suresh, Bikash, Prakash, Sujan, Anil, Rajan, Dipendra"),
    f: L("Sita, Sunita, Anita, Sabina, Pratima, Rina, Sarita, Binita"),
    s: L("Sharma, Adhikari, Thapa, Gurung, Rai, Shrestha, Karki, Tamang, Magar, Poudel, Bhattarai, Khatri"),
  },
  // Bhutan: two personal names, no family name (the second word is part of the personal name).
  bt: {
    kind: "gf",
    m: L("Tshering, Karma, Sonam, Pema, Kinga, Jigme, Ugyen, Tenzin"),
    f: L("Dechen, Choden, Tashi, Yeshey, Kezang, Lhamo, Sangay, Pema"),
    s: [...P("Zangpo/Zangmo, Wangchuk/Wangmo, Penjor/Pelden, Gyeltshen/Dema, Lhendup/Yangzom, Tobgay/Pelzom"), ...L("Dorji, Namgay")],
  },
  // ---------- East Asia (family name first) ----------
  jp: {
    kind: "fg",
    m: L("Haruto, Ren, Sota, Yuto, Kenji, Takumi, Daiki, Hiroshi"),
    f: L("Yui, Hina, Sakura, Aoi, Mio, Haruka, Emi, Misaki"),
    s: L("Sato, Suzuki, Takahashi, Tanaka, Watanabe, Ito, Yamamoto, Nakamura, Kobayashi, Kato, Yoshida, Yamada"),
  },
  kr: {
    kind: "fg",
    m: L("Min-jun, Seo-jun, Ji-ho, Hyun-woo, Dong-hyun, Jae-won, Sung-min, Tae-yang"),
    f: L("Seo-yeon, Ji-woo, Ha-eun, Soo-jin, Min-seo, Yu-na, Ji-yeon, Eun-ji"),
    s: L("Kim, Lee, Park, Choi, Jung, Kang, Cho, Yoon, Jang, Lim, Han, Oh"),
  },
  tw: {
    kind: "fg",
    m: L("Chia-hao, Chih-ming, Wei-ting, Cheng-han, Yu-hsiang, Po-jen, Kuan-yu, Ming-che"),
    f: L("Shu-fen, Mei-ling, Yu-ting, Hui-chun, Pei-shan, Ya-ting, Chia-yi, Hsin-yi"),
    s: L("Chen, Lin, Huang, Chang, Lee, Wang, Wu, Liu, Tsai, Yang, Hsu, Cheng"),
  },
  hk: { kind: "fg", m: HK_M, f: HK_F, s: L("Chan, Wong, Lee, Cheung, Lau, Leung, Ho, Ng, Yip, Tam, Lam, Chow") },
  // Macau spells Cantonese names in its own (Portuguese-influenced) romanisation, as separate words.
  mo: {
    kind: "fg",
    m: L("Chi Meng, Wai Keong, Kuok Hong, Iat Seng, Kin Man, Chon Kit, Weng Hong, Sio Chong"),
    f: L("Sio Fong, Wai Man, Mei Leng, Ka Man, Lai Kuan, Hoi Ian, Man Wai, Sut Mui"),
    s: L("Chan, Lei, Ho, Leong, Lao, Ng, Sou, Wong, Chu, Iong, Lam, Cheong"),
  },
  // ---------- South-East Asia ----------
  vn: {
    kind: "vi",
    m: L("Hùng, Dũng, Nam, Khoa, Long, Tuấn, Phúc, Hải, Bảo, Thịnh"),
    f: L("Lan, Hương, Linh, Trang, Thảo, Mai, Anh, Hà, Ngân, Phương"),
    s: L("Nguyễn, Trần, Lê, Phạm, Hoàng, Huỳnh, Phan, Vũ, Võ, Đặng, Bùi, Đỗ"),
    mid: { m: L("Văn, Hữu, Quang, Minh, Đức, Thanh"), f: L("Thị, Ngọc, Thu, Kim, Hồng, Thanh") },
  },
  th: {
    kind: "gf",
    m: L("Somchai, Anan, Prasert, Kittisak, Nattapong, Sompong, Thanakorn, Chaiwat"),
    f: L("Somsri, Siriporn, Pranee, Nattaya, Kanokwan, Supaporn, Ratchanee, Waranya"),
    s: L("Jaidee, Srisuk, Wongsakul, Chaiyasit, Boonmee, Rattanakorn, Saetang, Kaewmanee, Phromma, Sukhum, Intharat, Charoenporn"),
  },
  km: {
    kind: "fg",
    m: L("Vannak, Sokha, Dara, Rithy, Sovann, Piseth, Vireak, Chanthou"),
    f: L("Sophea, Chantha, Sreymom, Sreyleak, Kunthea, Davy, Bopha, Malis"),
    s: L("Sok, Chea, Kim, Chhun, Heng, Keo, Ly, Meas, Mao, Ouk, Pich, Sao"),
  },
  lo: {
    kind: "gf",
    m: L("Somchit, Bounmy, Khamphet, Souksavanh, Vilay, Sengdao, Phetsamone, Anousone"),
    f: L("Vanida, Keomany, Noy, Khamla, Phonesavanh, Malavanh, Souphaphone, Daovone"),
    s: L("Vongsa, Phommachanh, Sisavath, Keomanivong, Xayavong, Inthavong, Phetsarath, Souvannavong, Vongphachanh, Chanthavong"),
  },
  // Myanmar: no family names; the second word is part of the personal name.
  mm: {
    kind: "gf",
    m: L("Aung Kyaw, Zaw Min, Htet Aung, Kyaw Zin, Min Thu, Than Htike, Soe Moe, Nay Lin"),
    f: L("Thida, Khin Su, Su Su, Hnin, Aye Aye, Moe Moe, Thandar, Phyu Phyu"),
    // [male ending, female ending]: the second word differs by sex.
    s: P("Win/Hlaing, Htay/Nwe, Naing/Mon, Oo/Swe, Thant/Yi, Lwin/Thu, Myint/Aye, Aung/San"),
  },
  ms: { kind: "bin", m: MS_M, f: MS_F, s: [], fa: MS_FA },
  zc: { kind: "fg", m: ZC_M, f: ZC_F, s: ZC_S },
  // Singapore writes "binte" and "s/o, d/o"; Malaysia writes "binti" and "a/l, a/p".
  ms_sg: { kind: "bin", m: MS_M, f: MS_F, s: [], fa: MS_FA, lab: ["bin", "binte"] },
  ta_sg: {
    kind: "al",
    m: TA_M,
    f: TA_F,
    s: [],
    fa: TA_FA,
    lab: ["s/o", "d/o"],
  },
  ta: {
    kind: "al",
    m: TA_M,
    f: TA_F,
    s: [],
    fa: TA_FA,
  },
  id: {
    kind: "gf",
    m: L("Budi, Agus, Eko, Andi, Rizky, Dimas, Bayu, Hendra"),
    f: L("Siti, Dewi, Sri, Putri, Ayu, Rina, Wulan, Indah"),
    // Javanese/Sundanese second names change with gender (-a/-o for men, -i/-ti for women); Batak clan names do not.
    s: [
      ...P("Saputra/Saputri, Pratama/Pratiwi, Kurniawan/Kurniawati, Setiawan/Setiawati, Hidayat/Hidayati, Susanto/Susanti, Hartono/Hartini, Wijaya/Wijayanti"),
      ...L("Siregar, Nasution, Simanjuntak, Lubis, Harahap, Hasibuan"),
    ],
  },
  // Philippines: Given + mother's maiden surname + father's surname.
  ph: {
    kind: "g2",
    m: L("Juan, Jose, Miguel, Mark, John Paul, Jericho, Carlo, Angelo"),
    f: L("Maria, Angelica, Jasmine, Katrina, Kristine, Joanna, Christine, Rhea"),
    s: L("Santos, Reyes, Lopez, Bautista, Ocampo, Garcia, Mendoza, Torres, Dela Cruz, Villanueva, Ramos, Aquino"),
  },
  // ---------- Africa ----------
  af: {
    kind: "gf",
    m: L("Johan, Pieter, Francois, Hendrik, Willem, Christiaan, Jacques, Andries"),
    f: L("Annelie, Marlene, Elmarie, Karin, Liezel, Anri, Charlene, Retha"),
    s: L("van der Merwe, Botha, Pretorius, du Plessis, Venter, Kruger, Joubert, Nel, Steyn, Fourie, Swanepoel, Coetzee"),
  },
  zu: {
    kind: "gf",
    m: L("Sipho, Thabo, Themba, Bongani, Mandla, Lungile, Sizwe, Tshepo"),
    f: L("Nomsa, Thandi, Lerato, Zanele, Nokuthula, Palesa, Naledi, Ayanda"),
    s: L("Nkosi, Dlamini, Mokoena, Khumalo, Ndlovu, Molefe, Mahlangu, Zulu, Sithole, Mthembu, Radebe, Ngcobo"),
  },
  yo: {
    kind: "gf",
    m: L("Adebayo, Oluwaseun, Tunde, Femi, Kunle, Babatunde, Segun, Olumide"),
    f: L("Folake, Funmilayo, Yetunde, Adeola, Titilayo, Bukola, Omolara, Temitope"),
    s: L("Ogunleye, Adeyemi, Balogun, Adeleke, Oyelaran, Ogunbanjo, Olaniyan, Akintola"),
  },
  ig: {
    kind: "gf",
    m: L("Chinedu, Emeka, Ikenna, Obinna, Chukwudi, Nnamdi, Uchenna, Ifeanyi"),
    f: L("Chiamaka, Ngozi, Adaeze, Chidinma, Amara, Nkechi, Ifeoma, Uchechi"),
    s: L("Okafor, Nwosu, Okeke, Eze, Obi, Nnadi, Okonkwo, Umeh"),
  },
  ha: {
    kind: "gf",
    m: L("Ibrahim, Musa, Abubakar, Aminu, Yusuf, Sani, Bashir, Garba"),
    f: L("Aisha, Fatima, Hauwa, Zainab, Hadiza, Maryam, Rabi, Binta"),
    s: L("Danjuma, Bello, Abdullahi, Suleiman, Mohammed, Lawal, Usman, Yakubu"),
  },
  gh: {
    kind: "gf",
    m: L("Kwame, Kofi, Kwabena, Kwaku, Yaw, Kojo, Kwesi, Nana"),
    f: L("Ama, Abena, Akosua, Adwoa, Afia, Esi, Efua, Yaa"),
    s: L("Mensah, Owusu, Boateng, Asante, Appiah, Osei, Agyeman, Ampofo, Darko, Amoah"),
  },
};

// Mixed countries reuse the language cultures: the French-speaking parts of CH/BE/LU/MC/CA use "fr",
// the Italian-speaking parts of CH/MC use "it", Flanders uses "nl".
type Mix = ReadonlyArray<readonly [culture: string, weight: number]>;
const one = (id: string): Mix => [[id, 1]];

/** Surfshark country code -> naming cultures (with weights where a country is mixed). */
const COUNTRY_CULTURES: Record<string, Mix> = {
  AD: one("ca"), AE: one("ae"), AL: one("sq"), AM: one("hy"), AR: one("es1"), AT: one("at"), AU: one("en"),
  AZ: one("az"), BA: [["bs", 5], ["sr", 3], ["hr", 2]], BD: one("bn"), BE: [["nl_be", 6], ["fr_be", 4]], BG: one("bg"),
  BN: one("ms"), BO: one("es2"), BR: one("br"), BS: one("en"), BT: one("bt"), BZ: [["en", 1], ["es1", 1]],
  CA: [["en", 7], ["fr", 3]], CH: [["ch", 12], ["fr", 5], ["it", 2]], CL: one("es2"), CO: one("es2"), CR: one("es2"),
  CY: one("cy"), CZ: one("cs"), DE: one("de"), DK: one("da"), DZ: one("mag"), EC: one("es2"), EE: one("et"),
  EG: one("eg"), ES: one("es2"), FI: one("fi"), FR: one("fr"), GB: one("en"), GE: one("ka"), GH: one("gh"),
  GL: [["kl", 9], ["da", 1]], GR: one("el"), HK: one("hk"), HR: one("hr"), HU: one("hu"), ID: one("id"),
  IE: one("ie"), IL: one("he"), IM: one("im"), IN: [["in_n", 5], ["in_s", 3], ["in_e", 2]], IS: one("is"), IT: one("it"), JP: one("jp"),
  KH: one("km"), KR: one("kr"), KZ: one("kk"), LA: one("lo"), LI: one("li"), LK: one("lk"), LT: one("lt"), LU: [["lu", 1], ["fr", 1]],
  LV: one("lv"), MA: one("mag"), MC: [["fr", 1], ["it", 1]], MD: one("md"), ME: one("me"), MK: one("mk"),
  MM: one("mm"), MN: one("mn"), MO: one("mo"), MT: one("mt"), MX: one("es2"), MY: [["ms", 6], ["zc", 3], ["ta", 1]],
  NG: [["yo", 1], ["ig", 1], ["ha", 1]], NL: one("nl"), NO: one("no"), NP: one("np"), NZ: one("en"), PA: one("es2"),
  PE: one("es2"), PH: one("ph"), PK: one("pk"), PL: one("pl"), PR: one("es2"), PT: one("pt"), PY: one("es2"),
  RO: one("ro"), RS: one("sr"), SA: one("sa"), SE: one("sv"), SG: [["zc", 7], ["ms_sg", 2], ["ta_sg", 1]], SI: one("sl"),
  SK: one("sk"), TH: one("th"), TR: one("tr"), TW: one("tw"), UA: one("ua"), US: one("en"), UY: one("es2"),
  UZ: one("uz"), VE: one("es2"), VN: one("vn"), ZA: [["en", 3], ["af", 2], ["zu", 5]],
};

/** Country codes that have naming data (exported for the check script). */
export const NAME_COUNTRY_CODES: readonly string[] = Object.keys(COUNTRY_CULTURES);

export function hasNameSuggestions(countryCode: string): boolean {
  return Object.prototype.hasOwnProperty.call(COUNTRY_CULTURES, countryCode.trim().toUpperCase());
}

export interface SuggestOptions {
  /** Random source in [0,1); injectable for tests. Defaults to Math.random. */
  rng?: () => number;
  /** Names that must not be suggested (existing profile names), compared case-insensitively. */
  exclude?: Iterable<string>;
}

const pick = <T>(arr: readonly T[], rng: () => number): T => arr[Math.floor(rng() * arr.length) % arr.length];
const surnameFor = (s: Surname, g: Gender): string => (typeof s === "string" ? s : g === "m" ? s[0] : s[1]);

function pickCulture(mix: Mix, rng: () => number): Culture {
  const total = mix.reduce((n, [, w]) => n + w, 0);
  let r = rng() * total;
  for (const [id, w] of mix) {
    r -= w;
    if (r < 0) return CULTURES[id];
  }
  return CULTURES[mix[mix.length - 1][0]];
}

/** Picks an element different from `not` (compared by identity) when the pool has more than one. */
function pickOther<T>(arr: readonly T[], not: T, rng: () => number): T {
  if (arr.length < 2) return arr[0];
  const i = arr.indexOf(not);
  const j = Math.floor(rng() * (arr.length - 1)) % (arr.length - 1);
  return arr[j >= i && i >= 0 ? j + 1 : j];
}

/** The name as its components, in the order the culture writes them. */
function build(c: Culture, g: Gender, rng: () => number): string[] {
  const given = pick(g === "m" ? c.m : c.f, rng);
  switch (c.kind) {
    case "gf":
      return [given, surnameFor(pick(c.s, rng), g)];
    case "fg":
      return [surnameFor(pick(c.s, rng), g), given];
    case "g2": {
      const first = pick(c.s, rng);
      const second = pickOther(c.s, first, rng);
      return [given, surnameFor(first, g), surnameFor(second, g)];
    }
    case "vi": {
      const mid = c.mid ?? { m: [], f: [] };
      return [surnameFor(pick(c.s, rng), g), pick(g === "m" ? mid.m : mid.f, rng), given];
    }
    case "ua":
      return [given, surnameFor(pick(c.pat ?? [], rng), g), surnameFor(pick(c.s, rng), g)];
    case "gff":
      return [given, pick(c.m, rng), surnameFor(pick(c.s, rng), g)];
    case "bin":
      return [given, surnameFor(c.lab ?? ["bin", "binti"], g), pick(c.fa ?? [], rng)];
    case "al":
      return [given, surnameFor(c.lab ?? ["a/l", "a/p"], g), pick(c.fa ?? [], rng)];
  }
}

/**
 * Up to `count` distinct local-style names for a Surfshark country code. Returns [] for a code
 * with no naming data. Gender is drawn per name; names in `exclude` are never returned.
 */
export function suggestNames(countryCode: string, count = 3, opts: SuggestOptions = {}): string[] {
  const code = countryCode.trim().toUpperCase();
  if (!hasNameSuggestions(code)) return [];
  const rng = opts.rng ?? Math.random;
  const seen = new Set<string>();
  for (const e of opts.exclude ?? []) seen.add(e.trim().toLowerCase());
  const out: string[] = [];
  for (let attempt = 0; attempt < count * 40 && out.length < count; attempt++) {
    const culture = pickCulture(COUNTRY_CULTURES[code], rng);
    const parts = build(culture, rng() < 0.5 ? "m" : "f", rng);
    // "Thomas Thomas", "Aye Aye Aye": a word that shows up in two different components reads as a
    // mistake. A repeat inside one component (the Burmese given name "Moe Moe") is fine.
    const words = parts.flatMap((x) => [...new Set(x.toLowerCase().split(" "))]);
    if (new Set(words).size !== words.length) continue;
    const name = parts.join(" ");
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

/** Test hook: the raw culture table, so the check script can assert structural rules. */
export const __CULTURES_FOR_CHECK = CULTURES;
export const __COUNTRY_CULTURES_FOR_CHECK = COUNTRY_CULTURES;
