/**
 * 多語言排印驗收樣稿：同一份結構（序、編、兩章、表、圖、公式、清單、引文、注釋、參考文獻、後記），
 * 以各語言的示意文字填入，用來檢查十款模板在不同文字系統下的排印。
 * 內容是 PSG 自撰的排版測試文字（談書籍版面），不是翻譯成品；第二批語言的文字未經母語審校，只供排版驗收。
 */
import type { BookLanguage } from '../../../src/interior/language';
import { SAMPLE_FIGURE } from './sample';

interface Lex {
  preface: string; prefaceP: [string, string]; sign: string;
  part: string; partIntro: string;
  ch1: string; s1: string; s1a: string; s2: string; s3: string; summary: string;
  ch2: string; c2s1: string; c2s2: string;
  /** 正文段落：至少六段，依序取用 */
  p: string[];
  notes: [string, string, string];
  list: [string, string, string, string];
  quote: string;
  table: { cap: string; head: [string, string, string]; rows: [string, string, string][]; src: string };
  fig: string; def: [string, string];
  refs: [string, string, string]; refsTitle: string;
  after: string; afterP: string;
}

const LEX: Partial<Record<BookLanguage, Lex>> = {
  en: {
    preface: 'Preface', prefaceP: ['This book asks how the page carries an argument. Layout is not decoration added to content; it is the path along which readers recognise hierarchy, weigh evidence and move between the text and its notes.', 'The chapters can be read on their own, but together they form a single case. Part One sets out the problem and method; Part Two tests the framework against examples.'], sign: 'The Author\nAutumn 2026',
    part: 'Problem and Method', partIntro: 'This part defines the object of study and explains the framework and sources. Readers interested only in the conclusions may turn directly to Part Two.',
    ch1: 'The Page as an Argument', s1: 'Posing the Problem', s1a: 'Limits of Existing Studies', s2: 'An Analytical Framework', s3: 'Verse and Quotation', summary: 'Summary',
    ch2: 'Notes, Figures and the Distance of Evidence', c2s1: 'Where Notes Belong', c2s2: 'Figures and Text',
    p: [
      'Reading a page is never a matter of spreading attention evenly across every word. Readers first take in the outline of headings and paragraphs, decide where to linger, and travel between the text and the foot of the page whenever a note is called.',
      'Most discussions of book design judge the page by its beauty and rarely treat layout as part of the argument itself. This chapter takes a different view: it reads the text block, type size, leading and heading system as a structural grammar.',
      'The approach has two advantages. It allows very different books to be compared within one framework, and it gives each design decision a reason that can be tested rather than defended as a matter of taste.',
      'Existing research falls broadly into two groups: histories of type and printing, and studies of publishing workflows. Both are rich in examples, yet neither addresses directly how a layout carries an argument.',
      'A measure that is too long makes readers lose their place at the line break; one that is too short chops sentences into fragments. Academic books usually set between sixty and seventy-five characters to the line.',
      'The value of a layout lies less in precise measurement than in a habit of systematic thought: when a book is hard going, we should ask where the bottleneck lies rather than simply enlarging the type or adding white space.',
    ],
    notes: ['On the distribution of attention in reading, see the classic eye-movement studies in cognitive psychology.', 'The few exceptions are concentrated where academic publishing meets textbook design.', 'The sample consists of one hundred and twenty academic titles chosen by the author; the method is described in the appendix.'],
    list: ['Format: how the book is held and how much a page can hold;', 'Text block: measure, number of lines and margins;', 'Type: the colour of the text and the contrast of headings;', 'Notes: the distance between evidence and argument.'],
    quote: 'Typography exists to honour content. Like oratory, music, dance, calligraphy—like anything that lends its grace to language—typography is an art that can be deliberately misused.',
    table: { cap: 'Indicators of page hierarchy', head: ['Level', 'Indicator', 'Method'], rows: [['Text block', 'Characters per line, lines per page', 'Measured'], ['Headings', 'Levels, space above and below', 'Measured'], ['Notes', 'Size, rule, numbering', 'Inspected']], src: 'Source: compiled by the author.' },
    fig: 'Average measure of the sample books (2019–2025)', def: ['Page hierarchy', 'the structure a reader can recognise from size, weight, space and position alone, without reading the words.'],
    refs: ['Bringhurst, Robert. *The Elements of Typographic Style*. Vancouver: Hartley & Marks, 2004.', 'Tschichold, Jan. *The Form of the Book*. Point Roberts: Hartley & Marks, 1991.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Bibliography',
    after: 'Afterword', afterP: 'The first draft of this book was finished three years ago. I thank the colleagues who read it and the editors whose patience shaped every page.',
  },
  de: {
    preface: 'Vorwort', prefaceP: ['Dieses Buch fragt, wie eine Seite ein Argument trägt. Gestaltung ist kein Schmuck, der dem Inhalt hinzugefügt wird, sondern der Weg, auf dem Leserinnen und Leser Gliederung erkennen und Belege prüfen.', 'Die Kapitel lassen sich einzeln lesen, bilden aber zusammen einen Gedankengang.'], sign: 'Der Verfasser\nHerbst 2026',
    part: 'Fragestellung und Methode', partIntro: 'Dieser Teil bestimmt den Gegenstand und erläutert Analyseraster und Quellen.',
    ch1: 'Die Seite als Argument', s1: 'Fragestellung', s1a: 'Grenzen der Forschung', s2: 'Ein Analyseraster', s3: 'Vers und Zitat', summary: 'Zusammenfassung',
    ch2: 'Anmerkungen, Abbildungen und die Nähe der Belege', c2s1: 'Der Ort der Anmerkungen', c2s2: 'Abbildungen und Text',
    p: [
      'Das Lesen einer Seite ist nie eine gleichmäßige Verteilung der Aufmerksamkeit auf jedes Wort. Zuerst erfassen wir den Umriss von Überschriften und Absätzen, dann entscheiden wir, wo wir verweilen, und wechseln bei jedem Anmerkungszeichen zwischen Text und Fußnote.',
      'Die meisten Darstellungen der Buchgestaltung beurteilen die Seite nach ihrer Schönheit und behandeln das Layout selten als Teil der Argumentation. Dieses Kapitel versteht Satzspiegel, Schriftgrad, Zeilenabstand und Gliederung als strukturelle Grammatik.',
      'Der Ansatz hat zwei Vorteile: Er macht unterschiedliche Bücher vergleichbar, und er liefert für jede Gestaltungsentscheidung eine überprüfbare Begründung statt einer bloßen Geschmacksfrage.',
      'Die vorhandene Forschung gliedert sich grob in Geschichten der Schrift und des Drucks einerseits und Untersuchungen verlagsseitiger Arbeitsabläufe andererseits.',
      'Ist die Zeile zu lang, verlieren Lesende beim Zeilenwechsel den Anschluss; ist sie zu kurz, zerfallen die Sätze. Wissenschaftliche Bücher setzen meist sechzig bis fünfundsiebzig Zeichen je Zeile.',
      'Der Wert einer Gestaltung liegt weniger im exakten Maß als in einer Gewohnheit systematischen Denkens: Wo ein Buch mühsam zu lesen ist, fragen wir nach dem Engpass, statt einfach die Schrift zu vergrößern.',
    ],
    notes: ['Zur Verteilung der Aufmerksamkeit beim Lesen vgl. die klassischen Blickbewegungsstudien.', 'Die wenigen Ausnahmen liegen an der Schnittstelle von Wissenschaftsverlag und Lehrbuch.', 'Die Stichprobe umfasst einhundertzwanzig wissenschaftliche Titel; zur Methode siehe den Anhang.'],
    list: ['Format: wie das Buch gehalten wird;', 'Satzspiegel: Zeilenlänge, Zeilenzahl und Ränder;', 'Schrift: Grauwert des Textes und Kontrast der Überschriften;', 'Anmerkungen: Abstand zwischen Beleg und Argument.'],
    quote: '„Typografie ist eine Kunst, die dem Inhalt dient. Sie kann, wie jede Kunst, bewusst missbraucht werden.“',
    table: { cap: 'Indikatoren der Seitengliederung', head: ['Ebene', 'Indikator', 'Verfahren'], rows: [['Satzspiegel', 'Zeichen je Zeile, Zeilen je Seite', 'Messung'], ['Überschriften', 'Stufen, Abstände', 'Messung'], ['Anmerkungen', 'Grad, Linie, Zählung', 'Sichtprüfung']], src: 'Quelle: eigene Zusammenstellung.' },
    fig: 'Durchschnittliche Zeilenlänge der Stichprobe (2019–2025)', def: ['Seitengliederung', 'die Struktur, die allein an Grad, Gewicht, Weißraum und Position erkennbar ist.'],
    refs: ['Tschichold, Jan: *Ausgewählte Aufsätze über Fragen der Gestalt des Buches und der Typographie*. Basel: Birkhäuser, 1975.', 'Willberg, Hans Peter; Forssman, Friedrich: *Lesetypografie*. Mainz: Hermann Schmidt, 2010.', 'Smith, J.: *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Literaturverzeichnis',
    after: 'Nachwort', afterP: 'Der erste Entwurf dieses Buches entstand vor drei Jahren. Ich danke allen, die ihn gelesen haben.',
  },
  fr: {
    preface: 'Avant-propos', prefaceP: ['Ce livre se demande comment la page porte un raisonnement. La mise en page n’est pas un ornement ajouté au contenu : c’est le chemin par lequel le lecteur reconnaît la hiérarchie et vérifie les preuves.', 'Les chapitres peuvent se lire séparément, mais ils forment ensemble un seul propos.'], sign: 'L’auteur\nAutomne 2026',
    part: 'Problème et méthode', partIntro: 'Cette partie définit l’objet de l’étude et présente le cadre d’analyse et les sources.',
    ch1: 'La page comme argument', s1: 'Position du problème', s1a: 'Limites des travaux existants', s2: 'Un cadre d’analyse', s3: 'Vers et citations', summary: 'Conclusion',
    ch2: 'Notes, figures et distance de la preuve', c2s1: 'La place des notes', c2s2: 'Figures et texte',
    p: [
      'Lire une page ne consiste jamais à répartir également son attention sur chaque mot. Le lecteur saisit d’abord la silhouette des titres et des paragraphes, choisit où s’arrêter, puis va et vient entre le texte et le bas de page à chaque appel de note.',
      'La plupart des études jugent la page à sa beauté et traitent rarement la mise en page comme une partie de l’argumentation. Ce chapitre lit la justification, le corps, l’interlignage et la titraille comme une grammaire structurelle.',
      'L’approche présente deux avantages : elle permet de comparer des livres très différents et elle fonde chaque choix de mise en page sur une raison vérifiable plutôt que sur le goût.',
      'Les travaux existants se répartissent en deux groupes : histoires de la typographie et de l’imprimerie d’une part, études des chaînes éditoriales d’autre part.',
      'Une ligne trop longue fait perdre le fil au passage à la ligne ; une ligne trop courte hache les phrases. Les ouvrages savants composent en général de soixante à soixante-quinze signes par ligne.',
      'La valeur d’une mise en page tient moins à la mesure exacte qu’à une habitude de pensée systématique : quand un livre se lit mal, cherchons le goulet d’étranglement plutôt que d’agrandir le texte.',
    ],
    notes: ['Sur la répartition de l’attention, voir les études classiques sur les mouvements oculaires.', 'Les rares exceptions relèvent du croisement entre édition savante et manuel scolaire.', 'L’échantillon compte cent vingt titres universitaires ; la méthode est exposée en annexe.'],
    list: ['le format : la tenue en main et la quantité de texte par page ;', 'la justification : longueur de ligne, nombre de lignes, marges ;', 'le caractère : le gris typographique et le contraste des titres ;', 'les notes : la distance entre la preuve et l’argument.'],
    quote: '« La typographie existe pour honorer le contenu ; comme tout art qui prête sa grâce au langage, elle peut être délibérément détournée. »',
    table: { cap: 'Indicateurs de la hiérarchie de page', head: ['Niveau', 'Indicateur', 'Méthode'], rows: [['Justification', 'Signes par ligne, lignes par page', 'Mesure'], ['Titres', 'Niveaux, espaces', 'Mesure'], ['Notes', 'Corps, filet, numérotation', 'Examen']], src: 'Source : compilation de l’auteur.' },
    fig: 'Longueur moyenne de ligne de l’échantillon (2019-2025)', def: ['Hiérarchie de page', 'la structure reconnaissable par le seul corps, la graisse, le blanc et la position.'],
    refs: ['Richaudeau, François. *Manuel de typographie et de mise en page*. Paris : Retz, 1989.', 'Lexique des règles typographiques en usage à l’Imprimerie nationale. Paris : Imprimerie nationale, 2002.', 'Smith, J. *Typography and Argument*. Londres : Example Press, 2022.'], refsTitle: 'Bibliographie',
    after: 'Postface', afterP: 'La première version de ce livre a été achevée il y a trois ans. Je remercie les collègues qui l’ont relue.',
  },
  es: {
    preface: 'Prólogo', prefaceP: ['Este libro se pregunta cómo la página sostiene un argumento. La maquetación no es un adorno añadido al contenido, sino el camino por el que el lector reconoce la jerarquía y contrasta las pruebas.', 'Los capítulos pueden leerse por separado, pero juntos forman un solo razonamiento.'], sign: 'El autor\nOtoño de 2026',
    part: 'Problema y método', partIntro: 'Esta parte define el objeto de estudio y explica el marco de análisis y las fuentes.',
    ch1: 'La página como argumento', s1: 'Planteamiento', s1a: 'Límites de los estudios previos', s2: 'Un marco de análisis', s3: 'Verso y cita', summary: 'Recapitulación',
    ch2: 'Notas, figuras y la distancia de la prueba', c2s1: 'El lugar de las notas', c2s2: 'Figuras y texto',
    p: [
      'Leer una página nunca consiste en repartir la atención por igual entre todas las palabras. Primero percibimos el contorno de títulos y párrafos, decidimos dónde detenernos y vamos y venimos entre el texto y el pie de página cada vez que aparece una llamada.',
      'La mayoría de los estudios juzgan la página por su belleza y rara vez tratan la maquetación como parte del argumento. Este capítulo lee la caja de texto, el cuerpo, el interlineado y los títulos como una gramática estructural.',
      'El enfoque tiene dos ventajas: permite comparar libros muy distintos y ofrece a cada decisión de diseño una razón comprobable en lugar de una cuestión de gusto.',
      'La investigación existente se divide en historias de la tipografía y de la imprenta, por un lado, y estudios de los procesos editoriales, por otro.',
      'Una línea demasiado larga hace que el lector se pierda al cambiar de renglón; una demasiado corta trocea las frases. Los libros académicos suelen componer entre sesenta y setenta y cinco caracteres por línea.',
      'El valor de una maquetación reside menos en la medida exacta que en un hábito de pensamiento sistemático: cuando un libro se lee con dificultad, hay que buscar el cuello de botella.',
    ],
    notes: ['Sobre el reparto de la atención, véanse los estudios clásicos de movimientos oculares.', 'Las pocas excepciones se concentran entre la edición académica y el libro de texto.', 'La muestra reúne ciento veinte títulos académicos; el método se describe en el apéndice.'],
    list: ['el formato: cómo se sostiene el libro;', 'la caja: longitud de línea, número de líneas y márgenes;', 'la letra: el gris del texto y el contraste de los títulos;', 'las notas: la distancia entre la prueba y el argumento.'],
    quote: '«La tipografía existe para honrar el contenido; como todo arte que presta su gracia al lenguaje, puede usarse mal deliberadamente».',
    table: { cap: 'Indicadores de la jerarquía de página', head: ['Nivel', 'Indicador', 'Método'], rows: [['Caja', 'Caracteres por línea, líneas por página', 'Medición'], ['Títulos', 'Niveles, espacios', 'Medición'], ['Notas', 'Cuerpo, filete, numeración', 'Inspección']], src: 'Fuente: elaboración propia.' },
    fig: 'Longitud media de línea de la muestra (2019-2025)', def: ['Jerarquía de página', 'la estructura que se reconoce solo por el cuerpo, el peso, el blanco y la posición.'],
    refs: ['Martínez de Sousa, José. *Manual de estilo de la lengua española*. Gijón: Trea, 2015.', 'Kloss, Gerardo. *Entre el diseño y la edición*. México: UAM, 2002.', 'Smith, J. *Typography and Argument*. Londres: Example Press, 2022.'], refsTitle: 'Bibliografía',
    after: 'Epílogo', afterP: 'El primer borrador de este libro se terminó hace tres años. Agradezco a los colegas que lo leyeron.',
  },
  ru: {
    preface: 'Предисловие', prefaceP: ['Эта книга задаётся вопросом, как страница несёт аргумент. Вёрстка — не украшение, добавленное к содержанию, а путь, по которому читатель узнаёт иерархию и проверяет доказательства.', 'Главы можно читать по отдельности, но вместе они составляют единое рассуждение.'], sign: 'Автор\nОсень 2026 г.',
    part: 'Проблема и метод', partIntro: 'В этой части определяется предмет исследования и описываются аналитическая схема и источники.',
    ch1: 'Страница как аргумент', s1: 'Постановка проблемы', s1a: 'Ограничения существующих работ', s2: 'Аналитическая схема', s3: 'Стихи и цитаты', summary: 'Выводы',
    ch2: 'Примечания, иллюстрации и дистанция доказательства', c2s1: 'Место примечаний', c2s2: 'Иллюстрации и текст',
    p: [
      'Чтение страницы никогда не сводится к равномерному распределению внимания между словами. Сначала читатель охватывает контур заголовков и абзацев, затем решает, где задержаться, и при каждой сноске переходит от текста к нижнему полю.',
      'Большинство работ оценивают страницу по её красоте и редко рассматривают вёрстку как часть аргументации. В этой главе формат полосы, кегль, интерлиньяж и система заголовков понимаются как структурная грамматика.',
      'У такого подхода два преимущества: он позволяет сравнивать очень разные книги и даёт каждому решению проверяемое основание вместо ссылки на вкус.',
      'Существующие исследования делятся на истории шрифта и книгопечатания и работы об издательских процессах.',
      'Слишком длинная строка заставляет читателя терять место при переходе; слишком короткая дробит фразы. В научных книгах обычно набирают от шестидесяти до семидесяти пяти знаков в строке.',
      'Ценность вёрстки не столько в точной мере, сколько в привычке системно мыслить: если книга читается трудно, нужно искать узкое место, а не просто увеличивать кегль.',
    ],
    notes: ['О распределении внимания при чтении см. классические исследования движений глаз.', 'Немногие исключения сосредоточены на стыке научного издания и учебника.', 'Выборка включает сто двадцать научных изданий; метод описан в приложении.'],
    list: ['формат: как книга лежит в руке;', 'полоса набора: длина строки, число строк и поля;', 'шрифт: цвет набора и контраст заголовков;', 'примечания: расстояние между доказательством и аргументом.'],
    quote: '«Типографика существует, чтобы служить содержанию; как любое искусство, придающее речи изящество, её можно намеренно употребить во зло».',
    table: { cap: 'Показатели иерархии полосы', head: ['Уровень', 'Показатель', 'Метод'], rows: [['Полоса', 'Знаков в строке, строк на полосе', 'Измерение'], ['Заголовки', 'Ступени, отбивки', 'Измерение'], ['Примечания', 'Кегль, линейка, нумерация', 'Осмотр']], src: 'Источник: составлено автором.' },
    fig: 'Средняя длина строки в выборке (2019–2025)', def: ['Иерархия полосы', 'структура, узнаваемая только по кеглю, насыщенности, пробелам и положению.'],
    refs: ['Кричевский В. Г. *Типографика в терминах и образах*. М.: Слово, 2000.', 'Мильчин А. Э., Чельцова Л. К. *Справочник издателя и автора*. М.: Олма-Пресс, 2003.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Список литературы',
    after: 'Послесловие', afterP: 'Первый вариант книги был завершён три года назад. Благодарю коллег, прочитавших рукопись.',
  },
  uk: {
    preface: 'Передмова', prefaceP: ['Ця книжка запитує, як сторінка несе аргумент. Верстка — не прикраса, додана до змісту, а шлях, яким читач розпізнає ієрархію та перевіряє докази.', 'Розділи можна читати окремо, але разом вони становлять одне міркування.'], sign: 'Автор\nОсінь 2026 р.',
    part: 'Проблема і метод', partIntro: 'У цій частині визначено предмет дослідження та описано аналітичну схему і джерела.',
    ch1: 'Сторінка як аргумент', s1: 'Постановка проблеми', s1a: 'Обмеження наявних праць', s2: 'Аналітична схема', s3: 'Вірші та цитати', summary: 'Висновки',
    ch2: 'Примітки, ілюстрації та відстань доказу', c2s1: 'Місце приміток', c2s2: 'Ілюстрації і текст',
    p: [
      'Читання сторінки ніколи не зводиться до рівномірного розподілу уваги між словами. Спершу читач охоплює контур заголовків і абзаців, потім вирішує, де затриматися, і при кожній виносці переходить від тексту до нижнього поля.',
      'Більшість праць оцінюють сторінку за її красою й рідко розглядають верстку як частину аргументації. У цьому розділі формат шпальти, кегль, інтерліньяж і система заголовків постають як структурна граматика.',
      'Такий підхід має дві переваги: він дає змогу порівнювати дуже різні книжки і надає кожному рішенню перевірюване підґрунтя.',
      'Наявні дослідження поділяються на історії шрифту й друкарства та праці про видавничі процеси.',
      'Задовгий рядок змушує читача губитися при переході; закороткий подрібнює речення. У наукових книжках зазвичай набирають від шістдесяти до сімдесяти п’яти знаків у рядку.',
      'Цінність верстки не стільки в точній мірі, скільки у звичці системно мислити: якщо книжка читається важко, треба шукати вузьке місце.',
    ],
    notes: ['Про розподіл уваги під час читання див. класичні дослідження рухів очей.', 'Нечисленні винятки зосереджені на межі наукового видання й підручника.', 'Вибірка охоплює сто двадцять наукових видань; метод описано в додатку.'],
    list: ['формат: як книжка лежить у руці;', 'шпальта: довжина рядка, кількість рядків і поля;', 'шрифт: колір набору і контраст заголовків;', 'примітки: відстань між доказом і аргументом.'],
    quote: '«Типографіка існує, щоб служити змістові; як будь-яке мистецтво, що надає мові вишуканості, її можна навмисно використати на зле».',
    table: { cap: 'Показники ієрархії шпальти', head: ['Рівень', 'Показник', 'Метод'], rows: [['Шпальта', 'Знаків у рядку, рядків на сторінці', 'Вимір'], ['Заголовки', 'Ступені, відбивки', 'Вимір'], ['Примітки', 'Кегль, лінійка, нумерація', 'Огляд']], src: 'Джерело: укладено автором.' },
    fig: 'Середня довжина рядка у вибірці (2019–2025)', def: ['Ієрархія шпальти', 'структура, яку можна розпізнати лише за кеглем, насиченістю, пробілами та положенням.'],
    refs: ['Шевчук Т. *Основи верстки*. Київ: Приклад, 2019.', 'Іваненко О. *Книжкова типографіка*. Львів: Приклад, 2021.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Список літератури',
    after: 'Післямова', afterP: 'Перший варіант книжки завершено три роки тому. Дякую колегам, які прочитали рукопис.',
  },
  el: {
    preface: 'Πρόλογος', prefaceP: ['Το βιβλίο αυτό ρωτά πώς η σελίδα φέρει ένα επιχείρημα. Η σελιδοποίηση δεν είναι διακόσμηση που προστίθεται στο περιεχόμενο· είναι ο δρόμος από τον οποίο ο αναγνώστης αναγνωρίζει την ιεραρχία.', 'Τα κεφάλαια διαβάζονται και χωριστά, αλλά μαζί συγκροτούν ένα ενιαίο σκεπτικό.'], sign: 'Ο συγγραφέας\nΦθινόπωρο 2026',
    part: 'Πρόβλημα και μέθοδος', partIntro: 'Το μέρος αυτό ορίζει το αντικείμενο και εξηγεί το πλαίσιο ανάλυσης και τις πηγές.',
    ch1: 'Η σελίδα ως επιχείρημα', s1: 'Διατύπωση του προβλήματος', s1a: 'Όρια της έρευνας', s2: 'Πλαίσιο ανάλυσης', s3: 'Στίχοι και παραθέματα', summary: 'Σύνοψη',
    ch2: 'Σημειώσεις, εικόνες και η απόσταση της τεκμηρίωσης', c2s1: 'Η θέση των σημειώσεων', c2s2: 'Εικόνες και κείμενο',
    p: [
      'Η ανάγνωση μιας σελίδας δεν μοιράζει ποτέ την προσοχή εξίσου σε κάθε λέξη. Ο αναγνώστης συλλαμβάνει πρώτα το περίγραμμα των τίτλων και των παραγράφων, αποφασίζει πού θα σταθεί και πηγαινοέρχεται ανάμεσα στο κείμενο και στις υποσημειώσεις.',
      'Οι περισσότερες μελέτες κρίνουν τη σελίδα με βάση την ομορφιά της και σπάνια αντιμετωπίζουν τη σελιδοποίηση ως μέρος του επιχειρήματος.',
      'Η προσέγγιση έχει δύο πλεονεκτήματα: επιτρέπει τη σύγκριση πολύ διαφορετικών βιβλίων και δίνει σε κάθε απόφαση έναν έλεγξιμο λόγο.',
      'Η υπάρχουσα έρευνα χωρίζεται σε ιστορίες της τυπογραφίας και σε μελέτες των εκδοτικών διαδικασιών.',
      'Μια πολύ μακριά γραμμή κάνει τον αναγνώστη να χάνεται στην αλλαγή σειράς· μια πολύ κοντή κατακερματίζει τις προτάσεις.',
      'Η αξία μιας σελιδοποίησης βρίσκεται λιγότερο στο ακριβές μέτρο και περισσότερο σε μια συνήθεια συστηματικής σκέψης.',
    ],
    notes: ['Για την κατανομή της προσοχής βλ. τις κλασικές μελέτες οφθαλμικών κινήσεων.', 'Οι λίγες εξαιρέσεις εντοπίζονται ανάμεσα στην ακαδημαϊκή έκδοση και το εγχειρίδιο.', 'Το δείγμα περιλαμβάνει εκατόν είκοσι ακαδημαϊκούς τίτλους.'],
    list: ['το σχήμα: πώς κρατιέται το βιβλίο·', 'το πλαίσιο κειμένου: μήκος γραμμής και περιθώρια·', 'τα στοιχεία: η απόχρωση του κειμένου·', 'οι σημειώσεις: η απόσταση τεκμηρίου και επιχειρήματος.'],
    quote: '«Η τυπογραφία υπάρχει για να τιμά το περιεχόμενο· όπως κάθε τέχνη που χαρίζει χάρη στη γλώσσα, μπορεί να χρησιμοποιηθεί σκόπιμα κακώς».',
    table: { cap: 'Δείκτες ιεραρχίας σελίδας', head: ['Επίπεδο', 'Δείκτης', 'Μέθοδος'], rows: [['Πλαίσιο', 'Χαρακτήρες ανά γραμμή', 'Μέτρηση'], ['Τίτλοι', 'Βαθμίδες, διάστιχα', 'Μέτρηση'], ['Σημειώσεις', 'Μέγεθος, γραμμή, αρίθμηση', 'Έλεγχος']], src: 'Πηγή: επεξεργασία του συγγραφέα.' },
    fig: 'Μέσο μήκος γραμμής του δείγματος (2019–2025)', def: ['Ιεραρχία σελίδας', 'η δομή που αναγνωρίζεται μόνο από το μέγεθος, το βάρος, τον λευκό χώρο και τη θέση.'],
    refs: ['Παπαδόπουλος, Γ. *Τυπογραφία και βιβλίο*. Αθήνα: Παράδειγμα, 2020.', 'Νικολάου, Ε. *Η σελίδα*. Θεσσαλονίκη: Παράδειγμα, 2018.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Βιβλιογραφία',
    after: 'Επίλογος', afterP: 'Το πρώτο σχέδιο του βιβλίου ολοκληρώθηκε πριν από τρία χρόνια. Ευχαριστώ τους συναδέλφους που το διάβασαν.',
  },
  ar: {
    preface: 'تقديم', prefaceP: ['يسأل هذا الكتاب كيف تحمل الصفحة حجةً. فالإخراج ليس زينةً تُضاف إلى المضمون، بل هو الطريق الذي يتعرّف به القارئ على تراتب الأفكار ويتحقق من الأدلة.', 'يمكن قراءة كل فصل على حدة، لكن الفصول معًا تؤلف حجةً واحدة.'], sign: 'المؤلف\nخريف 2026',
    part: 'المسألة والمنهج', partIntro: 'يحدد هذا القسم موضوع الدراسة ويشرح إطار التحليل والمصادر.',
    ch1: 'الصفحة بوصفها حجة', s1: 'طرح المسألة', s1a: 'حدود الدراسات السابقة', s2: 'إطار للتحليل', s3: 'الشعر والاقتباس', summary: 'خلاصة',
    ch2: 'الحواشي والأشكال ومسافة الدليل', c2s1: 'موضع الحواشي', c2s2: 'الأشكال والنص',
    p: [
      'لا تعني قراءة الصفحة توزيع الانتباه بالتساوي على كل كلمة. فالقارئ يلتقط أولًا هيئة العناوين والفقرات، ثم يقرر أين يتوقف، وينتقل بين المتن وأسفل الصفحة كلما صادف إحالة إلى حاشية.',
      'تحكم أغلب الدراسات على الصفحة بجمالها، ونادرًا ما تعدّ الإخراج جزءًا من الحجة نفسها. أما هذا الفصل فيقرأ مساحة المتن وحجم الحرف والمسافة بين السطور ونظام العناوين بوصفها نحوًا بنيويًا.',
      'ولهذا المنهج ميزتان: فهو يتيح المقارنة بين كتب شديدة الاختلاف، ويمنح كل قرار تصميمي سببًا قابلًا للفحص بدلًا من الاحتكام إلى الذوق.',
      'تنقسم الدراسات القائمة إلى تواريخ للخط والطباعة من جهة، ودراسات لعمليات النشر من جهة أخرى.',
      'السطر الطويل جدًا يُضيع على القارئ موضعه عند الانتقال، والسطر القصير جدًا يقطّع الجمل. وتُصفّ الكتب الأكاديمية عادةً بما بين ستين وخمسة وسبعين حرفًا في السطر.',
      'لا تكمن قيمة الإخراج في القياس الدقيق بقدر ما تكمن في عادة التفكير المنهجي: فإذا صعبت قراءة كتاب، فلنبحث عن موضع الاختناق بدل تكبير الحرف.',
    ],
    notes: ['عن توزيع الانتباه في القراءة انظر الدراسات الكلاسيكية في حركة العين.', 'تتركز الاستثناءات القليلة عند التقاء النشر الأكاديمي بالكتاب المدرسي.', 'تضم العينة مئة وعشرين عنوانًا أكاديميًا، والمنهج مشروح في الملحق.'],
    list: ['القطع: كيف يُمسك الكتاب باليد؛', 'مساحة المتن: طول السطر وعدد الأسطر والهوامش؛', 'الحرف: لون النص وتباين العناوين؛', 'الحواشي: المسافة بين الدليل والحجة.'],
    quote: '«وُجدت الطباعة لتكرّم المضمون؛ وهي كسائر الفنون التي تضفي على اللغة رونقها، قد يُساء استعمالها عمدًا».',
    table: { cap: 'مؤشرات تراتب الصفحة', head: ['المستوى', 'المؤشر', 'الطريقة'], rows: [['مساحة المتن', 'حروف السطر، أسطر الصفحة', 'قياس'], ['العناوين', 'الدرجات والمسافات', 'قياس'], ['الحواشي', 'الحجم والخط الفاصل والترقيم', 'معاينة']], src: 'المصدر: من إعداد المؤلف.' },
    fig: 'متوسط طول السطر في العينة (2019–2025)', def: ['تراتب الصفحة', 'البنية التي يمكن التعرف إليها من الحجم والثقل والبياض والموضع وحدها.'],
    refs: ['الحسيني، أحمد. *فن الإخراج الصحفي*. القاهرة: دار المثال، 2018.', 'العلي، سلمى. *الخط والطباعة*. بيروت: دار المثال، 2020.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'المراجع',
    after: 'خاتمة', afterP: 'أُنجزت المسودة الأولى لهذا الكتاب قبل ثلاث سنوات. أشكر الزملاء الذين قرؤوها والمحررين على صبرهم.',
  },
  fa: {
    preface: 'پیشگفتار', prefaceP: ['این کتاب می‌پرسد صفحه چگونه استدلالی را حمل می‌کند. صفحه‌آرایی زینتی افزوده بر محتوا نیست، بلکه راهی است که خواننده از آن سلسله‌مراتب را می‌شناسد.', 'فصل‌ها را می‌توان جداگانه خواند، اما با هم استدلالی واحد می‌سازند.'], sign: 'نویسنده\nپاییز ۲۰۲۶',
    part: 'مسئله و روش', partIntro: 'این بخش موضوع پژوهش را تعریف و چارچوب تحلیل و منابع را معرفی می‌کند.',
    ch1: 'صفحه به‌مثابه استدلال', s1: 'طرح مسئله', s1a: 'محدودیت‌های پژوهش‌های پیشین', s2: 'چارچوب تحلیل', s3: 'شعر و نقل‌قول', summary: 'جمع‌بندی',
    ch2: 'پانوشت‌ها، تصاویر و فاصلهٔ شاهد', c2s1: 'جای پانوشت', c2s2: 'تصویر و متن',
    p: [
      'خواندن یک صفحه هرگز به معنای تقسیم یکسان توجه میان همهٔ واژه‌ها نیست. خواننده نخست طرح کلی عنوان‌ها و بندها را می‌بیند، سپس تصمیم می‌گیرد کجا درنگ کند و با هر ارجاع میان متن و پانوشت رفت‌وآمد می‌کند.',
      'بیشتر پژوهش‌ها صفحه را با زیبایی‌اش می‌سنجند و کمتر صفحه‌آرایی را بخشی از خود استدلال می‌دانند.',
      'این رویکرد دو مزیت دارد: مقایسهٔ کتاب‌های بسیار متفاوت را ممکن می‌کند و برای هر تصمیم طراحی دلیلی آزمودنی فراهم می‌آورد.',
      'پژوهش‌های موجود به تاریخ حروف و چاپ از یک سو و مطالعهٔ فرایندهای نشر از سوی دیگر تقسیم می‌شوند.',
      'سطر بسیار بلند خواننده را هنگام رفتن به سطر بعد سردرگم می‌کند و سطر بسیار کوتاه جمله‌ها را تکه‌تکه.',
      'ارزش صفحه‌آرایی بیش از اندازه‌گیری دقیق در عادت به اندیشیدن نظام‌مند است.',
    ],
    notes: ['دربارهٔ توزیع توجه در خواندن بنگرید به پژوهش‌های کلاسیک حرکت چشم.', 'استثناهای اندک در مرز نشر دانشگاهی و کتاب درسی است.', 'نمونه شامل صد و بیست عنوان دانشگاهی است.'],
    list: ['قطع: کتاب چگونه در دست گرفته می‌شود؛', 'سطح متن: طول سطر، شمار سطرها و حاشیه‌ها؛', 'حروف: رنگ متن و تضاد عنوان‌ها؛', 'پانوشت‌ها: فاصلهٔ شاهد و استدلال.'],
    quote: '«تایپوگرافی برای بزرگداشت محتوا وجود دارد؛ و مانند هر هنری که به زبان لطف می‌بخشد، می‌توان آگاهانه از آن سوءاستفاده کرد.»',
    table: { cap: 'شاخص‌های سلسله‌مراتب صفحه', head: ['سطح', 'شاخص', 'روش'], rows: [['سطح متن', 'حرف در سطر، سطر در صفحه', 'اندازه‌گیری'], ['عنوان‌ها', 'درجه‌ها و فاصله‌ها', 'اندازه‌گیری'], ['پانوشت‌ها', 'اندازه، خط، شماره‌گذاری', 'بازبینی']], src: 'منبع: گردآوری نویسنده.' },
    fig: 'میانگین طول سطر در نمونه (۲۰۱۹–۲۰۲۵)', def: ['سلسله‌مراتب صفحه', 'ساختاری که تنها از اندازه، وزن، فضای سفید و جایگاه شناخته می‌شود.'],
    refs: ['احمدی، مریم. *صفحه‌آرایی کتاب*. تهران: نشر نمونه، ۱۴۰۱.', 'رضایی، علی. *حروف و چاپ*. شیراز: نشر نمونه، ۱۳۹۹.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'کتاب‌نامه',
    after: 'سخن پایانی', afterP: 'نخستین پیش‌نویس این کتاب سه سال پیش به پایان رسید. از همکارانی که آن را خواندند سپاسگزارم.',
  },
  he: {
    preface: 'הקדמה', prefaceP: ['ספר זה שואל כיצד הדף נושא טיעון. העימוד אינו קישוט המתווסף לתוכן, אלא הדרך שבה הקורא מזהה היררכיה ובודק ראיות.', 'אפשר לקרוא כל פרק בנפרד, אך יחד הם יוצרים טיעון אחד.'], sign: 'המחבר\nסתיו 2026',
    part: 'הבעיה והשיטה', partIntro: 'חלק זה מגדיר את מושא המחקר ומציג את מסגרת הניתוח ואת המקורות.',
    ch1: 'הדף כטיעון', s1: 'הצגת הבעיה', s1a: 'מגבלות המחקר הקיים', s2: 'מסגרת לניתוח', s3: 'שירה וציטוט', summary: 'סיכום',
    ch2: 'הערות, איורים ומרחק הראיה', c2s1: 'מקומן של ההערות', c2s2: 'איורים וטקסט',
    p: [
      'קריאת דף אינה חלוקה שווה של הקשב בין כל המילים. הקורא קולט תחילה את מתאר הכותרות והפסקאות, מחליט היכן להתעכב, ונע בין הטקסט לבין תחתית הדף בכל הפניה להערה.',
      'רוב המחקרים שופטים את הדף לפי יופיו ומעטים רואים בעימוד חלק מן הטיעון עצמו.',
      'לגישה זו שני יתרונות: היא מאפשרת להשוות ספרים שונים מאוד, ונותנת לכל החלטה עיצובית נימוק שאפשר לבדוק.',
      'המחקר הקיים מתחלק לתולדות האות והדפוס מזה ולמחקרי תהליכי ההוצאה לאור מזה.',
      'שורה ארוכה מדי גורמת לקורא לאבד את מקומו במעבר שורה; שורה קצרה מדי מפרקת את המשפטים.',
      'ערכו של עימוד טמון פחות במדידה מדויקת ויותר בהרגל של חשיבה שיטתית.',
    ],
    notes: ['על חלוקת הקשב בקריאה ראו את מחקרי תנועות העיניים הקלאסיים.', 'החריגים המעטים מצויים בין ההוצאה האקדמית לספר הלימוד.', 'המדגם כולל מאה ועשרים כותרים אקדמיים.'],
    list: ['הפורמט: כיצד הספר מוחזק ביד;', 'שטח הטקסט: אורך שורה, מספר שורות ושוליים;', 'האות: גוון הטקסט וניגוד הכותרות;', 'ההערות: המרחק בין הראיה לטיעון.'],
    quote: '״הטיפוגרפיה קיימת כדי לכבד את התוכן; ככל אמנות המעניקה חן ללשון, אפשר לנצלה לרעה במכוון.״',
    table: { cap: 'מדדי היררכיית הדף', head: ['רמה', 'מדד', 'שיטה'], rows: [['שטח הטקסט', 'תווים בשורה, שורות בדף', 'מדידה'], ['כותרות', 'דרגות ורווחים', 'מדידה'], ['הערות', 'גודל, קו, מספור', 'בדיקה']], src: 'מקור: עיבוד המחבר.' },
    fig: 'אורך שורה ממוצע במדגם (2019–2025)', def: ['היררכיית הדף', 'המבנה שניתן לזהות רק מגודל, משקל, רווח לבן ומיקום.'],
    refs: ['כהן, דוד. *אמנות העימוד*. תל אביב: הוצאת דוגמה, 2019.', 'לוי, רחל. *אות ודפוס*. ירושלים: הוצאת דוגמה, 2021.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'ביבליוגרפיה',
    after: 'אחרית דבר', afterP: 'הטיוטה הראשונה של הספר הושלמה לפני שלוש שנים. תודתי לעמיתים שקראו אותה.',
  },
  hi: {
    preface: 'प्रस्तावना', prefaceP: ['यह पुस्तक पूछती है कि पृष्ठ किसी तर्क को कैसे वहन करता है। पृष्ठ-सज्जा सामग्री पर जोड़ा गया अलंकरण नहीं, बल्कि वह मार्ग है जिससे पाठक संरचना को पहचानता है और प्रमाणों की जाँच करता है।', 'अध्याय अलग-अलग पढ़े जा सकते हैं, पर मिलकर वे एक ही तर्क बनाते हैं।'], sign: 'लेखक\nशरद 2026',
    part: 'समस्या और पद्धति', partIntro: 'यह भाग अध्ययन के विषय को परिभाषित करता है और विश्लेषण के ढाँचे तथा स्रोतों की व्याख्या करता है।',
    ch1: 'तर्क के रूप में पृष्ठ', s1: 'समस्या का प्रस्ताव', s1a: 'मौजूदा अध्ययनों की सीमाएँ', s2: 'विश्लेषण का ढाँचा', s3: 'पद्य और उद्धरण', summary: 'सारांश',
    ch2: 'टिप्पणियाँ, चित्र और प्रमाण की दूरी', c2s1: 'टिप्पणियों का स्थान', c2s2: 'चित्र और पाठ',
    p: [
      'किसी पृष्ठ को पढ़ना हर शब्द पर समान ध्यान बाँटना कभी नहीं होता। पाठक पहले शीर्षकों और अनुच्छेदों की रूपरेखा देखता है, फिर तय करता है कि कहाँ ठहरे, और हर टिप्पणी-संकेत पर पाठ और पृष्ठ के निचले भाग के बीच आता-जाता है।',
      'अधिकांश अध्ययन पृष्ठ को उसकी सुंदरता से आँकते हैं और पृष्ठ-सज्जा को तर्क का हिस्सा शायद ही मानते हैं। यह अध्याय पाठ-क्षेत्र, अक्षर-आकार, पंक्ति-अंतराल और शीर्षक-व्यवस्था को संरचनात्मक व्याकरण के रूप में पढ़ता है।',
      'इस दृष्टि के दो लाभ हैं: यह बहुत भिन्न पुस्तकों की तुलना संभव बनाती है और हर निर्णय को परखने योग्य कारण देती है।',
      'मौजूदा शोध मोटे तौर पर मुद्रण के इतिहास और प्रकाशन-प्रक्रियाओं के अध्ययन में बँटा हुआ है।',
      'बहुत लंबी पंक्ति पाठक को अगली पंक्ति पर भटका देती है; बहुत छोटी पंक्ति वाक्यों को टुकड़ों में बाँट देती है।',
      'पृष्ठ-सज्जा का मूल्य सटीक माप से अधिक व्यवस्थित सोच की आदत में है: कठिन पुस्तक में अक्षर बड़े करने के बजाय अड़चन खोजनी चाहिए।',
    ],
    notes: ['पठन में ध्यान के वितरण पर नेत्र-गति के शास्त्रीय अध्ययन देखें।', 'कुछ अपवाद अकादमिक प्रकाशन और पाठ्यपुस्तक के संगम पर हैं।', 'नमूने में एक सौ बीस अकादमिक पुस्तकें हैं; पद्धति परिशिष्ट में है।'],
    list: ['आकार: पुस्तक हाथ में कैसे पकड़ी जाती है;', 'पाठ-क्षेत्र: पंक्ति की लंबाई, पंक्तियों की संख्या और हाशिए;', 'अक्षर: पाठ का रंग और शीर्षकों का विरोधाभास;', 'टिप्पणियाँ: प्रमाण और तर्क के बीच की दूरी।'],
    quote: '“मुद्रण-कला सामग्री के सम्मान के लिए है; भाषा को सौंदर्य देने वाली हर कला की तरह इसका भी जान-बूझकर दुरुपयोग हो सकता है।”',
    table: { cap: 'पृष्ठ-संरचना के सूचक', head: ['स्तर', 'सूचक', 'विधि'], rows: [['पाठ-क्षेत्र', 'प्रति पंक्ति अक्षर, प्रति पृष्ठ पंक्तियाँ', 'मापन'], ['शीर्षक', 'स्तर और अंतराल', 'मापन'], ['टिप्पणियाँ', 'आकार, रेखा, क्रमांकन', 'निरीक्षण']], src: 'स्रोत: लेखक द्वारा संकलित।' },
    fig: 'नमूना पुस्तकों की औसत पंक्ति-लंबाई (2019–2025)', def: ['पृष्ठ-संरचना', 'वह ढाँचा जो केवल आकार, भार, रिक्त स्थान और स्थिति से पहचाना जाता है।'],
    refs: ['शर्मा, अनिल. *पुस्तक-सज्जा*. नई दिल्ली: उदाहरण प्रकाशन, 2019.', 'वर्मा, सीमा. *मुद्रण और अक्षर*. वाराणसी: उदाहरण प्रकाशन, 2021.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'संदर्भ-ग्रंथ सूची',
    after: 'उपसंहार', afterP: 'इस पुस्तक का पहला प्रारूप तीन वर्ष पहले पूरा हुआ। जिन सहयोगियों ने इसे पढ़ा, उनका आभार।',
  },
  sa: {
    preface: 'प्रस्तावना', prefaceP: ['अयं ग्रन्थः पृच्छति कथं पत्रं युक्तिं धारयतीति। पृष्ठविन्यासः विषयस्य अलङ्कारमात्रं न, अपि तु पाठकः येन मार्गेण क्रमं जानाति प्रमाणानि च परीक्षते सः।', 'अध्यायाः पृथक् पठितुं शक्याः, किन्तु एकत्र ते एकां युक्तिं रचयन्ति।'], sign: 'ग्रन्थकारः\nशरत् २०२६',
    part: 'समस्या पद्धतिश्च', partIntro: 'अस्मिन् भागे अध्ययनविषयः निरूप्यते विश्लेषणपद्धतिः स्रोतांसि च व्याख्यायन्ते।',
    ch1: 'युक्तिरूपं पत्रम्', s1: 'समस्याप्रस्तावः', s1a: 'पूर्वाध्ययनानां सीमाः', s2: 'विश्लेषणपद्धतिः', s3: 'पद्यम् उद्धरणं च', summary: 'उपसंहारः',
    ch2: 'टिप्पण्यः चित्राणि प्रमाणस्य दूरता च', c2s1: 'टिप्पणीनां स्थानम्', c2s2: 'चित्राणि पाठश्च',
    p: [
      'पत्रस्य पठनं सर्वेषु शब्देषु समानं अवधानवितरणं न भवति। पाठकः प्रथमं शीर्षकाणाम् अनुच्छेदानां च आकारं पश्यति, ततः कुत्र विरमेदिति निश्चिनोति।',
      'बहवः अध्ययनाः पत्रं सौन्दर्येण मूल्यांकयन्ति, विन्यासं युक्तेः अङ्गं विरलं मन्यन्ते।',
      'अस्याः दृष्टेः द्वौ लाभौ स्तः: भिन्नानां ग्रन्थानां तुलना शक्या, प्रत्येकस्य निर्णयस्य परीक्षणीयं कारणं च लभ्यते।',
      'विद्यमानं संशोधनं मुद्रणेतिहासे प्रकाशनप्रक्रियाध्ययने च विभक्तम्।',
      'अतिदीर्घा पङ्क्तिः पाठकं भ्रामयति; अतिह्रस्वा वाक्यानि खण्डयति।',
      'विन्यासस्य मूल्यं सूक्ष्ममापने अपेक्षया व्यवस्थितचिन्तनस्य अभ्यासे अधिकं वर्तते।',
    ],
    notes: ['पठने अवधानवितरणविषये नेत्रगत्यध्ययनानि द्रष्टव्यानि।', 'अल्पाः अपवादाः शैक्षिकप्रकाशनपाठ्यपुस्तकयोः सङ्गमे सन्ति।', 'निदर्शने विंशत्युत्तरशतं ग्रन्थाः सन्ति।'],
    list: ['आकारः: ग्रन्थः हस्ते कथं धार्यते;', 'पाठक्षेत्रम्: पङ्क्तिदैर्घ्यं पङ्क्तिसङ्ख्या च;', 'अक्षराणि: पाठस्य वर्णः शीर्षकाणां भेदश्च;', 'टिप्पण्यः: प्रमाणयुक्त्योः अन्तरम्।'],
    quote: '“अक्षरविन्यासः विषयस्य सम्मानाय वर्तते।”',
    table: { cap: 'पत्रक्रमस्य सूचकाः', head: ['स्तरः', 'सूचकः', 'विधिः'], rows: [['पाठक्षेत्रम्', 'पङ्क्तौ अक्षराणि', 'मापनम्'], ['शीर्षकाणि', 'स्तराः अन्तरालानि च', 'मापनम्'], ['टिप्पण्यः', 'आकारः रेखा क्रमाङ्कनं च', 'निरीक्षणम्']], src: 'स्रोतः: ग्रन्थकारेण सङ्कलितम्।' },
    fig: 'निदर्शनग्रन्थानां मध्यमा पङ्क्तिदीर्घता (२०१९–२०२५)', def: ['पत्रक्रमः', 'केवलं आकार-भार-रिक्तस्थान-स्थितिभिः ज्ञायमानः विन्यासः।'],
    refs: ['शास्त्री, रामः. *ग्रन्थविन्यासः*. वाराणसी: उदाहरणप्रकाशनम्, २०१९.', 'मिश्रः, सीता. *अक्षरकला*. पुणे: उदाहरणप्रकाशनम्, २०२१.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'ग्रन्थसूची',
    after: 'अन्तिमवचनम्', afterP: 'अस्य ग्रन्थस्य प्रथमः प्रारूपः वर्षत्रयात् पूर्वं समाप्तः। ये सहकारिणः तं पठितवन्तः तेभ्यः धन्यवादाः।',
  },
  th: {
    preface: 'คำนำ', prefaceP: ['หนังสือเล่มนี้ตั้งคำถามว่าหน้ากระดาษแบกรับข้อโต้แย้งได้อย่างไร การจัดหน้าไม่ใช่เครื่องประดับที่เติมลงบนเนื้อหา แต่เป็นเส้นทางที่ผู้อ่านใช้จำแนกลำดับชั้นและตรวจสอบหลักฐาน', 'แต่ละบทอ่านแยกกันได้ แต่เมื่อรวมกันก็เป็นข้อโต้แย้งเดียว'], sign: 'ผู้เขียน\nฤดูใบไม้ร่วง ๒๐๒๖',
    part: 'ปัญหาและวิธีการ', partIntro: 'ภาคนี้กำหนดสิ่งที่ศึกษาและอธิบายกรอบการวิเคราะห์กับแหล่งข้อมูล',
    ch1: 'หน้ากระดาษในฐานะข้อโต้แย้ง', s1: 'การตั้งปัญหา', s1a: 'ข้อจำกัดของงานที่มีอยู่', s2: 'กรอบการวิเคราะห์', s3: 'ร้อยกรองและคำอ้าง', summary: 'สรุป',
    ch2: 'เชิงอรรถ ภาพ และระยะของหลักฐาน', c2s1: 'ตำแหน่งของเชิงอรรถ', c2s2: 'ภาพและเนื้อความ',
    p: [
      'การอ่านหน้ากระดาษไม่เคยเป็นการกระจายความสนใจเท่า ๆ กันให้ทุกคำ ผู้อ่านจะเห็นโครงร่างของหัวเรื่องและย่อหน้าก่อน แล้วจึงตัดสินใจว่าจะหยุดตรงไหน และย้อนไปมาระหว่างเนื้อความกับท้ายหน้าทุกครั้งที่พบเครื่องหมายเชิงอรรถ',
      'งานศึกษาส่วนใหญ่ตัดสินหน้ากระดาษจากความงาม และไม่ค่อยมองการจัดหน้าว่าเป็นส่วนหนึ่งของข้อโต้แย้ง บทนี้อ่านพื้นที่ข้อความ ขนาดตัวอักษร ระยะบรรทัด และระบบหัวเรื่องในฐานะไวยากรณ์เชิงโครงสร้าง',
      'แนวทางนี้มีข้อดีสองประการ คือทำให้เปรียบเทียบหนังสือที่ต่างกันมากได้ และให้เหตุผลที่ตรวจสอบได้แก่การตัดสินใจทุกครั้ง',
      'งานวิจัยที่มีอยู่แบ่งออกเป็นประวัติศาสตร์ของตัวพิมพ์กับการศึกษากระบวนการสำนักพิมพ์',
      'บรรทัดที่ยาวเกินไปทำให้ผู้อ่านหลงตำแหน่ง บรรทัดที่สั้นเกินไปทำให้ประโยคขาดเป็นท่อน ๆ',
      'คุณค่าของการจัดหน้าอยู่ที่นิสัยการคิดอย่างเป็นระบบมากกว่าการวัดที่แม่นยำ',
    ],
    notes: ['เรื่องการกระจายความสนใจในการอ่าน ดูงานศึกษาการเคลื่อนไหวของดวงตา', 'ข้อยกเว้นไม่กี่กรณีอยู่ระหว่างสิ่งพิมพ์วิชาการกับตำราเรียน', 'กลุ่มตัวอย่างประกอบด้วยหนังสือวิชาการหนึ่งร้อยยี่สิบเล่ม'],
    list: ['รูปเล่ม: การถือหนังสือในมือ', 'พื้นที่ข้อความ: ความยาวบรรทัดและขอบกระดาษ', 'ตัวอักษร: น้ำหนักของเนื้อความและความต่างของหัวเรื่อง', 'เชิงอรรถ: ระยะระหว่างหลักฐานกับข้อโต้แย้ง'],
    quote: '“การพิมพ์มีไว้เพื่อให้เกียรติแก่เนื้อหา และเช่นเดียวกับศิลปะทุกแขนง อาจถูกใช้ในทางที่ผิดโดยเจตนา”',
    table: { cap: 'ตัวชี้วัดลำดับชั้นของหน้า', head: ['ระดับ', 'ตัวชี้วัด', 'วิธีการ'], rows: [['พื้นที่ข้อความ', 'อักษรต่อบรรทัด บรรทัดต่อหน้า', 'วัด'], ['หัวเรื่อง', 'ระดับและระยะ', 'วัด'], ['เชิงอรรถ', 'ขนาด เส้นคั่น การลำดับเลข', 'ตรวจดู']], src: 'ที่มา: ผู้เขียนรวบรวม' },
    fig: 'ความยาวบรรทัดเฉลี่ยของกลุ่มตัวอย่าง (2019–2025)', def: ['ลำดับชั้นของหน้า', 'โครงสร้างที่รู้ได้จากขนาด น้ำหนัก ที่ว่าง และตำแหน่งเพียงอย่างเดียว'],
    refs: ['สมชาย ใจดี. *ศิลปะการจัดหน้า*. กรุงเทพฯ: สำนักพิมพ์ตัวอย่าง, 2562.', 'สุดา รักไทย. *ตัวพิมพ์ไทย*. เชียงใหม่: สำนักพิมพ์ตัวอย่าง, 2564.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'บรรณานุกรม',
    after: 'ส่งท้าย', afterP: 'ร่างแรกของหนังสือเล่มนี้เสร็จเมื่อสามปีก่อน ขอขอบคุณเพื่อนร่วมงานที่ได้อ่าน',
  },
  vi: {
    preface: 'Lời nói đầu', prefaceP: ['Cuốn sách này đặt câu hỏi trang sách mang một lập luận như thế nào. Dàn trang không phải là trang trí thêm vào nội dung, mà là con đường để người đọc nhận ra thứ bậc và kiểm chứng bằng cớ.', 'Các chương có thể đọc riêng, nhưng gộp lại tạo thành một lập luận thống nhất.'], sign: 'Tác giả\nMùa thu 2026',
    part: 'Vấn đề và phương pháp', partIntro: 'Phần này xác định đối tượng nghiên cứu và trình bày khung phân tích cùng nguồn tư liệu.',
    ch1: 'Trang sách như một lập luận', s1: 'Đặt vấn đề', s1a: 'Giới hạn của các nghiên cứu trước', s2: 'Khung phân tích', s3: 'Thơ và trích dẫn', summary: 'Tiểu kết',
    ch2: 'Chú thích, hình ảnh và khoảng cách của bằng chứng', c2s1: 'Vị trí của chú thích', c2s2: 'Hình ảnh và văn bản',
    p: [
      'Đọc một trang sách chưa bao giờ là chia đều sự chú ý cho mọi chữ. Người đọc trước hết nắm đường nét của tiêu đề và đoạn văn, rồi quyết định dừng ở đâu, và đi lại giữa chính văn với chân trang mỗi khi gặp dấu chú thích.',
      'Phần lớn các nghiên cứu đánh giá trang sách theo vẻ đẹp và hiếm khi xem dàn trang là một phần của lập luận.',
      'Cách tiếp cận này có hai ưu điểm: cho phép so sánh những cuốn sách rất khác nhau và đem lại cho mỗi quyết định một lý do có thể kiểm chứng.',
      'Các nghiên cứu hiện có chia thành lịch sử chữ in và nghiên cứu quy trình xuất bản.',
      'Dòng quá dài khiến người đọc lạc chỗ khi xuống dòng; dòng quá ngắn cắt vụn câu văn.',
      'Giá trị của dàn trang nằm ở thói quen tư duy hệ thống hơn là ở số đo chính xác.',
    ],
    notes: ['Về sự phân bố chú ý khi đọc, xem các nghiên cứu kinh điển về chuyển động mắt.', 'Số ít ngoại lệ nằm giữa xuất bản học thuật và sách giáo khoa.', 'Mẫu gồm một trăm hai mươi đầu sách học thuật.'],
    list: ['khổ sách: cách cầm sách trên tay;', 'khung chữ: độ dài dòng, số dòng và lề;', 'kiểu chữ: độ đậm nhạt của văn bản;', 'chú thích: khoảng cách giữa bằng chứng và lập luận.'],
    quote: '“Nghệ thuật chữ in tồn tại để tôn vinh nội dung; như mọi nghệ thuật làm đẹp cho ngôn ngữ, nó có thể bị cố ý lạm dụng.”',
    table: { cap: 'Các chỉ số thứ bậc của trang', head: ['Cấp', 'Chỉ số', 'Phương pháp'], rows: [['Khung chữ', 'Ký tự mỗi dòng, dòng mỗi trang', 'Đo'], ['Tiêu đề', 'Cấp bậc, khoảng cách', 'Đo'], ['Chú thích', 'Cỡ chữ, đường kẻ, đánh số', 'Kiểm tra']], src: 'Nguồn: tác giả tổng hợp.' },
    fig: 'Độ dài dòng trung bình của mẫu (2019–2025)', def: ['Thứ bậc của trang', 'cấu trúc nhận ra được chỉ nhờ cỡ chữ, độ đậm, khoảng trắng và vị trí.'],
    refs: ['Nguyễn Văn An. *Nghệ thuật dàn trang*. Hà Nội: NXB Mẫu, 2019.', 'Trần Thị Bình. *Chữ in Việt Nam*. TP. Hồ Chí Minh: NXB Mẫu, 2021.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'Tài liệu tham khảo',
    after: 'Lời bạt', afterP: 'Bản thảo đầu tiên của cuốn sách được hoàn thành ba năm trước. Xin cảm ơn các đồng nghiệp đã đọc.',
  },
  my: {
    preface: 'နိဒါန်း', prefaceP: ['ဤစာအုပ်သည် စာမျက်နှာတစ်ခုက ဆင်ခြင်ချက်ကို မည်သို့ သယ်ဆောင်သနည်းဟု မေးသည်။ စာမျက်နှာ ဖွဲ့စည်းပုံသည် အကြောင်းအရာအပေါ် အလှဆင်ခြင်း မဟုတ်ပါ။', 'အခန်းတစ်ခုချင်း ဖတ်နိုင်သော်လည်း အတူတကွ ဆင်ခြင်ချက်တစ်ခု ဖြစ်သည်။'], sign: 'စာရေးသူ\n၂၀၂၆',
    part: 'ပြဿနာနှင့် နည်းလမ်း', partIntro: 'ဤအပိုင်းတွင် လေ့လာမည့်အရာနှင့် ခွဲခြမ်းစိတ်ဖြာမှုဘောင်ကို ရှင်းပြသည်။',
    ch1: 'ဆင်ခြင်ချက်အဖြစ် စာမျက်နှာ', s1: 'ပြဿနာ တင်ပြခြင်း', s1a: 'ယခင်လေ့လာမှုများ၏ ကန့်သတ်ချက်', s2: 'ခွဲခြမ်းစိတ်ဖြာမှုဘောင်', s3: 'ကဗျာနှင့် ကိုးကားချက်', summary: 'အနှစ်ချုပ်',
    ch2: 'မှတ်ချက်၊ ပုံနှင့် အထောက်အထား၏ အကွာအဝေး', c2s1: 'မှတ်ချက်၏ နေရာ', c2s2: 'ပုံနှင့် စာသား',
    p: [
      'စာမျက်နှာတစ်ခုကို ဖတ်ခြင်းသည် စကားလုံးတိုင်းကို တူညီစွာ အာရုံစိုက်ခြင်း မဟုတ်ပါ။ စာဖတ်သူသည် ခေါင်းစဉ်နှင့် စာပိုဒ်များ၏ ပုံသဏ္ဌာန်ကို ဦးစွာ မြင်ပြီး မည်သည့်နေရာတွင် ရပ်မည်ကို ဆုံးဖြတ်သည်။',
      'လေ့လာမှု အများစုသည် စာမျက်နှာကို အလှအပဖြင့် အကဲဖြတ်ကြပြီး ဖွဲ့စည်းပုံကို ဆင်ခြင်ချက်၏ အစိတ်အပိုင်းအဖြစ် မကြာခဏ မမြင်ကြပါ။',
      'ဤချဉ်းကပ်မှုတွင် အားသာချက် နှစ်ခုရှိသည်။ ကွဲပြားသော စာအုပ်များကို နှိုင်းယှဉ်နိုင်ပြီး ဆုံးဖြတ်ချက်တိုင်းအတွက် စစ်ဆေးနိုင်သော အကြောင်းပြချက် ရရှိသည်။',
      'ရှိပြီးသား သုတေသနများကို ပုံနှိပ်သမိုင်းနှင့် ထုတ်ဝေမှုလုပ်ငန်းစဉ် လေ့လာမှုဟူ၍ ခွဲခြားနိုင်သည်။',
      'အလွန်ရှည်သော စာကြောင်းသည် စာဖတ်သူကို လမ်းပျောက်စေပြီး အလွန်တိုသော စာကြောင်းသည် ဝါကျများကို အပိုင်းပိုင်း ဖြတ်တောက်သည်။',
      'ဖွဲ့စည်းပုံ၏ တန်ဖိုးသည် တိကျသော တိုင်းတာမှုထက် စနစ်တကျ တွေးခေါ်သည့် အလေ့အထတွင် ရှိသည်။',
    ],
    notes: ['စာဖတ်ရာတွင် အာရုံစိုက်မှုနှင့်ပတ်သက်၍ မျက်လုံးလှုပ်ရှားမှု လေ့လာချက်များကို ကြည့်ပါ။', 'ခြွင်းချက် အနည်းငယ်သည် ပညာရပ်ဆိုင်ရာ ထုတ်ဝေမှုနှင့် ဖတ်စာအုပ်ကြားတွင် ရှိသည်။', 'နမူနာတွင် ပညာရပ်ဆိုင်ရာ စာအုပ် တစ်ရာ့နှစ်ဆယ် ပါဝင်သည်။'],
    list: ['အရွယ်အစား - စာအုပ်ကို လက်ဖြင့် ကိုင်ပုံ', 'စာသားဧရိယာ - စာကြောင်းအရှည်နှင့် အနားသတ်', 'စာလုံး - စာသား၏ အရောင်', 'မှတ်ချက် - အထောက်အထားနှင့် ဆင်ခြင်ချက်ကြား အကွာအဝေး'],
    quote: '“စာလုံးပုံနှိပ်အတတ်သည် အကြောင်းအရာကို ဂုဏ်ပြုရန် ဖြစ်သည်။”',
    table: { cap: 'စာမျက်နှာ အဆင့်ဆင့် ညွှန်ကိန်းများ', head: ['အဆင့်', 'ညွှန်ကိန်း', 'နည်းလမ်း'], rows: [['စာသားဧရိယာ', 'စာကြောင်းတစ်ကြောင်းရှိ စာလုံး', 'တိုင်းတာ'], ['ခေါင်းစဉ်', 'အဆင့်နှင့် အကွာ', 'တိုင်းတာ'], ['မှတ်ချက်', 'အရွယ်၊ မျဉ်း၊ နံပါတ်', 'စစ်ဆေး']], src: 'ရင်းမြစ် - စာရေးသူ စုစည်းသည်။' },
    fig: 'နမူနာစာအုပ်များ၏ ပျမ်းမျှ စာကြောင်းအရှည် (2019–2025)', def: ['စာမျက်နှာ အဆင့်ဆင့်', 'အရွယ်၊ အလေး၊ နေရာလွတ်နှင့် တည်နေရာဖြင့်သာ သိနိုင်သော ဖွဲ့စည်းပုံ။'],
    refs: ['ဦးအောင်. *စာမျက်နှာ ဖွဲ့စည်းခြင်း*. ရန်ကုန် - နမူနာ, ၂၀၁၉.', 'ဒေါ်မြ. *မြန်မာစာလုံး*. မန္တလေး - နမူနာ, ၂၀၂၁.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'ကျမ်းကိုးစာရင်း',
    after: 'နိဂုံး', afterP: 'ဤစာအုပ်၏ ပထမမူကြမ်းကို လွန်ခဲ့သော သုံးနှစ်က ပြီးစီးခဲ့သည်။',
  },
  km: {
    preface: 'អារម្ភកថា', prefaceP: ['សៀវភៅនេះសួរថា តើទំព័រមួយផ្ទុកអំណះអំណាងដោយរបៀបណា។ ការរៀបចំទំព័រមិនមែនជាគ្រឿងលម្អបន្ថែមលើខ្លឹមសារទេ។', 'ជំពូកនីមួយៗអាចអានដាច់ដោយឡែក ប៉ុន្តែរួមគ្នាបង្កើតបានអំណះអំណាងតែមួយ។'], sign: 'អ្នកនិពន្ធ\n២០២៦',
    part: 'បញ្ហា និងវិធីសាស្ត្រ', partIntro: 'ផ្នែកនេះកំណត់វត្ថុនៃការសិក្សា និងពន្យល់ពីក្របខណ្ឌវិភាគ។',
    ch1: 'ទំព័រជាអំណះអំណាង', s1: 'ការលើកបញ្ហា', s1a: 'ដែនកំណត់នៃការសិក្សាមុន', s2: 'ក្របខណ្ឌវិភាគ', s3: 'កំណាព្យ និងសម្រង់', summary: 'សេចក្តីសង្ខេប',
    ch2: 'លេខយោង រូបភាព និងចម្ងាយនៃភស្តុតាង', c2s1: 'ទីតាំងលេខយោង', c2s2: 'រូបភាព និងអត្ថបទ',
    p: [
      'ការអានទំព័រមួយមិនដែលជាការបែងចែកការយកចិត្តទុកដាក់ស្មើៗគ្នាដល់គ្រប់ពាក្យទេ។ អ្នកអានមើលឃើញរូបរាងនៃចំណងជើង និងកថាខណ្ឌជាមុនសិន រួចសម្រេចចិត្តថាត្រូវឈប់នៅកន្លែងណា។',
      'ការសិក្សាភាគច្រើនវាយតម្លៃទំព័រតាមភាពស្រស់ស្អាត ហើយកម្រចាត់ទុកការរៀបចំទំព័រជាផ្នែកមួយនៃអំណះអំណាង។',
      'វិធីសាស្ត្រនេះមានគុណសម្បត្តិពីរ៖ អាចប្រៀបធៀបសៀវភៅខុសៗគ្នា និងផ្តល់ហេតុផលដែលអាចត្រួតពិនិត្យបានដល់ការសម្រេចចិត្តនីមួយៗ។',
      'ការស្រាវជ្រាវដែលមានស្រាប់ចែកជាប្រវត្តិនៃការបោះពុម្ព និងការសិក្សាដំណើរការបោះពុម្ពផ្សាយ។',
      'បន្ទាត់វែងពេកធ្វើឱ្យអ្នកអានវង្វេង ហើយបន្ទាត់ខ្លីពេកកាត់ប្រយោគជាដុំៗ។',
      'តម្លៃនៃការរៀបចំទំព័រស្ថិតនៅលើទម្លាប់គិតជាប្រព័ន្ធ ច្រើនជាងការវាស់វែងឱ្យបានច្បាស់។',
    ],
    notes: ['អំពីការយកចិត្តទុកដាក់ក្នុងការអាន សូមមើលការសិក្សាអំពីចលនាភ្នែក។', 'ករណីលើកលែងមួយចំនួនតូចស្ថិតនៅចន្លោះការបោះពុម្ពសិក្សា និងសៀវភៅសិក្សា។', 'គំរូរួមមានសៀវភៅសិក្សាមួយរយម្ភៃក្បាល។'],
    list: ['ទំហំ៖ របៀបកាន់សៀវភៅ', 'ផ្ទៃអត្ថបទ៖ ប្រវែងបន្ទាត់ និងរឹម', 'អក្សរ៖ ពណ៌នៃអត្ថបទ', 'លេខយោង៖ ចម្ងាយរវាងភស្តុតាង និងអំណះអំណាង'],
    quote: '“សិល្បៈអក្សរមានដើម្បីគោរពខ្លឹមសារ។”',
    table: { cap: 'សូចនាករនៃឋានានុក្រមទំព័រ', head: ['កម្រិត', 'សូចនាករ', 'វិធី'], rows: [['ផ្ទៃអត្ថបទ', 'តួអក្សរក្នុងមួយបន្ទាត់', 'វាស់'], ['ចំណងជើង', 'កម្រិត និងចន្លោះ', 'វាស់'], ['លេខយោង', 'ទំហំ បន្ទាត់ លេខរៀង', 'ពិនិត្យ']], src: 'ប្រភព៖ អ្នកនិពន្ធចងក្រង។' },
    fig: 'ប្រវែងបន្ទាត់មធ្យមនៃគំរូ (2019–2025)', def: ['ឋានានុក្រមទំព័រ', 'រចនាសម្ព័ន្ធដែលស្គាល់បានតែតាមទំហំ ទម្ងន់ ចន្លោះទទេ និងទីតាំង។'],
    refs: ['សុខ ចាន់. *សិល្បៈរៀបចំទំព័រ*. ភ្នំពេញ៖ គំរូ, ២០១៩.', 'ម៉ៅ ស្រី. *អក្សរខ្មែរ*. សៀមរាប៖ គំរូ, ២០២១.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'គន្ថនិទ្ទេស',
    after: 'បច្ឆិមកថា', afterP: 'សេចក្តីព្រាងដំបូងនៃសៀវភៅនេះបានបញ្ចប់កាលពីបីឆ្នាំមុន។',
  },
  bo: {
    preface: 'སྔོན་གླེང་།', prefaceP: ['དེབ་འདིས་ཤོག་ངོས་ཀྱིས་རྒྱུ་མཚན་ཇི་ལྟར་འཁུར་བ་དྲི་བ་ཡིན། ཤོག་ངོས་བཀོད་སྒྲིག་ནི་ནང་དོན་སྟེང་གི་རྒྱན་ཙམ་མ་ཡིན་ཏེ། ཀློག་པ་པོས་རིམ་པ་ངོས་འཛིན་བྱེད་པའི་ལམ་ཡིན།', 'ལེའུ་རེ་རེ་ཁེར་རྐྱང་ཀློག་ཆོག་ཀྱང་། མཉམ་དུ་རྒྱུ་མཚན་གཅིག་གྲུབ་ཡོད།'], sign: 'རྩོམ་པ་པོ།\n༢༠༢༦',
    part: 'གནད་དོན་དང་ཐབས་ལམ།', partIntro: 'ལེ་ཚན་འདིར་ཞིབ་འཇུག་གི་ཡུལ་ངོས་འཛིན་དང་དབྱེ་ཞིབ་ཀྱི་སྒྲོམ་གཞི་འགྲེལ་བཤད་བྱས་ཡོད།',
    ch1: 'རྒྱུ་མཚན་གྱི་ཤོག་ངོས།', s1: 'གནད་དོན་འདོན་པ།', s1a: 'སྔར་གྱི་ཞིབ་འཇུག་གི་ཚད་བཀག', s2: 'དབྱེ་ཞིབ་ཀྱི་སྒྲོམ་གཞི།', s3: 'སྙན་ངག་དང་ལུང་འདྲེན།', summary: 'མདོར་བསྡུས།',
    ch2: 'མཆན་འགྲེལ། རི་མོ། དཔང་རྟགས་ཀྱི་བར་ཐག', c2s1: 'མཆན་གྱི་གནས།', c2s2: 'རི་མོ་དང་ཡི་གེ',
    p: [
      'ཤོག་ངོས་གཅིག་ཀློག་པ་ནི་ཚིག་རེ་རེར་དོ་སྣང་ཆ་སྙོམས་སུ་བགོ་བ་མ་ཡིན། ཀློག་པ་པོས་དང་པོ་ཁ་བྱང་དང་ཚིག་ཚན་གྱི་དབྱིབས་མཐོང་ནས། གང་དུ་འཚམས་འཇོག་བྱ་མིན་ཐག་གཅོད་བྱེད།',
      'ཞིབ་འཇུག་མང་ཆེ་བས་ཤོག་ངོས་ཀྱི་མཛེས་ཆས་ལ་བལྟས་ནས་རིན་ཐང་གཅོད་ཅིང་། བཀོད་སྒྲིག་རྒྱུ་མཚན་གྱི་ཆ་ཤས་སུ་བརྩི་བ་ཉུང་།',
      'ཐབས་ལམ་འདི་ལ་ཁྱད་ཆོས་གཉིས་ཡོད། དེབ་མི་འདྲ་བ་བསྡུར་ཐུབ་པ་དང་། ཐག་གཅོད་རེ་རེར་བརྟག་ཐུབ་པའི་རྒྱུ་མཚན་སྤྲོད།',
      'ད་ཡོད་ཞིབ་འཇུག་ནི་པར་སྐྲུན་ལོ་རྒྱུས་དང་དཔེ་སྐྲུན་བྱ་རིམ་གྱི་ཞིབ་འཇུག་ཏུ་དབྱེ།',
      'ཐིག་ཕྲེང་རིང་དྲགས་ན་ཀློག་པ་པོ་འཁྱམས་ཤིང་། ཐུང་དྲགས་ན་ཚིག་གྲུབ་དུམ་བུར་གཅོད།',
      'བཀོད་སྒྲིག་གི་རིན་ཐང་ནི་ཚད་འཇལ་ཞིབ་ཕྲའི་ལས་མ་ལག་ལྡན་པའི་བསམ་བློའི་གོམས་གཤིས་ལ་ཡོད།',
    ],
    notes: ['ཀློག་སྐབས་ཀྱི་དོ་སྣང་སྐོར་མིག་གི་འགུལ་སྐྱོད་ཞིབ་འཇུག་ལ་གཟིགས།', 'དམིགས་བསལ་ཉུང་ཤས་ནི་རིག་གཞུང་དཔེ་སྐྲུན་དང་སློབ་དེབ་བར་ཡོད།', 'དཔེ་མཚོན་ལ་རིག་གཞུང་དཔེ་དེབ་བརྒྱ་དང་ཉི་ཤུ་ཡོད།'],
    list: ['ཚད། དེབ་ལག་ཏུ་འཛིན་སྟངས།', 'ཡི་གེའི་ས་ཁུལ། ཐིག་ཕྲེང་གི་རིང་ཚད།', 'ཡིག་གཟུགས། ཡི་གེའི་ཁ་དོག', 'མཆན། དཔང་རྟགས་དང་རྒྱུ་མཚན་བར་གྱི་ཐག'],
    quote: '“ཡིག་གཟུགས་བཀོད་སྒྲིག་ནི་ནང་དོན་ལ་གུས་བཀུར་བྱེད་ཆེད་ཡིན།”',
    table: { cap: 'ཤོག་ངོས་རིམ་པའི་མཚོན་རྟགས།', head: ['རིམ་པ།', 'མཚོན་རྟགས།', 'ཐབས།'], rows: [['ཡི་གེའི་ས་ཁུལ།', 'ཐིག་ཕྲེང་རེའི་ཡི་གེ', 'འཇལ།'], ['ཁ་བྱང་།', 'རིམ་པ་དང་བར་ཐག', 'འཇལ།'], ['མཆན།', 'ཆེ་ཆུང་། ཐིག ཨང་།', 'ལྟ་ཞིབ།']], src: 'ཁུངས། རྩོམ་པ་པོས་བསྒྲིགས།' },
    fig: 'དཔེ་མཚོན་དེབ་ཀྱི་ཐིག་ཕྲེང་རིང་ཚད་ཆ་སྙོམས། (2019–2025)', def: ['ཤོག་ངོས་རིམ་པ།', 'ཆེ་ཆུང་དང་ལྗིད་ཚད། སྟོང་ཆ། གནས་ཙམ་གྱིས་ངོས་ཟིན་པའི་སྒྲིག་གཞི།'],
    refs: ['བཀྲ་ཤིས། *ཤོག་ངོས་བཀོད་སྒྲིག*. ལྷ་ས། དཔེ་མཚོན་དཔེ་སྐྲུན་ཁང་། ༢༠༡༩།', 'སྒྲོལ་མ། *བོད་ཡིག་ཡིག་གཟུགས*. ཟི་ལིང་། དཔེ་མཚོན་དཔེ་སྐྲུན་ཁང་། ༢༠༢༡།', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: 'དཔྱད་གཞིའི་དཔེ་ཐོ།',
    after: 'མཇུག་བྱང་།', afterP: 'དེབ་འདིའི་ཟིན་བྲིས་དང་པོ་ལོ་གསུམ་གྱི་སྔོན་ལ་གྲུབ། ཀློག་མཁན་གྲོགས་པོ་རྣམས་ལ་ཐུགས་རྗེ་ཆེ།',
  },
  ja: {
    preface: 'はじめに', prefaceP: ['本書は、紙面がどのように議論を担うのかを問う。組版は内容に添えられた飾りではなく、読者が構造を見分け、証拠を確かめるための道筋である。', '各章は独立して読めるが、全体としてひとつの議論をなしている。'], sign: '著者\n二〇二六年秋',
    part: '問題と方法', partIntro: '本部では研究対象を定め、分析の枠組みと資料を説明する。',
    ch1: '議論としての紙面', s1: '問題の所在', s1a: '先行研究の限界', s2: '分析の枠組み', s3: '詩文と引用', summary: 'まとめ',
    ch2: '注・図表と証拠の距離', c2s1: '注の位置', c2s2: '図表と本文',
    p: [
      '一頁を読むという行為は、すべての文字に均等に注意を配ることではない。読者はまず見出しと段落の輪郭をとらえ、どこで立ち止まるかを決め、注番号に出会うたびに本文と脚注のあいだを往復する。',
      'これまでの議論の多くは紙面を美しさで評価し、組版を議論そのものの一部として扱うことは少なかった。本章では版面、文字サイズ、行間、見出しの体系を「構造の文法」として読む。',
      'この視点には二つの利点がある。異なる種類の本を同じ枠組みで比べられること、そして設計上の判断に検証可能な理由を与えられることである。',
      '先行研究は、書体と印刷の歴史を扱うものと、出版工程を扱うものにおおむね分かれる。',
      '行長が長すぎると改行のたびに次の行を見失い、短すぎると文が細切れになる。和文の学術書では一行三十八字から四十五字が多い。',
      '組版の意義は精密な測定にあるのではなく、体系的に考える習慣にある。読みにくい本に出会ったら、文字を大きくする前に、どこに隘路があるのかを問うべきである。',
    ],
    notes: ['読書における注意の配分については、眼球運動に関する古典的研究を参照。', '例外の多くは学術出版と教科書設計の境界に見られる。', '標本は著者が選んだ学術書百二十点。方法は付録に記す。'],
    list: ['判型：本の持ち方と一頁の情報量；', '版面：行長、行数、余白；', '書体：本文の濃度と見出しの対比；', '注：証拠と本文の距離。'],
    quote: '文字の秩序は、思考の秩序である。',
    table: { cap: '紙面の階層を測る指標', head: ['階層', '指標', '方法'], rows: [['版面', '字詰め・行数', '実測'], ['見出し', '段階・前後のアキ', '実測'], ['注', '文字サイズ・罫・番号', '目視']], src: '出典：著者作成。' },
    fig: '標本書籍の平均行長（2019—2025）', def: ['紙面の階層', '本文を読まずに、文字サイズ、太さ、余白、位置だけで識別できる構造。'],
    refs: ['府川充男『組版原論』太田出版、1996年。', '小林章『欧文書体』美術出版社、2005年。', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: '参考文献',
    after: 'あとがき', afterP: '本書の初稿は三年前に書き上げた。原稿を読んでくださった方々と、編集部の忍耐に感謝する。',
  },
  ko: {
    preface: '머리말', prefaceP: ['이 책은 지면이 어떻게 논증을 담는지 묻는다. 편집 디자인은 내용에 덧붙인 장식이 아니라, 독자가 위계를 알아보고 근거를 확인하는 길이다.', '각 장은 따로 읽을 수 있지만 함께 하나의 논증을 이룬다.'], sign: '지은이\n2026년 가을',
    part: '문제와 방법', partIntro: '이 부에서는 연구 대상을 정하고 분석의 틀과 자료를 설명한다.',
    ch1: '논증으로서의 지면', s1: '문제 제기', s1a: '선행 연구의 한계', s2: '분석의 틀', s3: '시와 인용', summary: '요약',
    ch2: '주석, 도표와 근거의 거리', c2s1: '주석의 위치', c2s2: '도표와 본문',
    p: [
      '한 쪽을 읽는 일은 모든 글자에 주의를 고르게 나누는 일이 아니다. 독자는 먼저 제목과 문단의 윤곽을 보고, 어디에 머물지 정한 뒤, 주석 번호를 만날 때마다 본문과 각주 사이를 오간다.',
      '기존 논의의 대부분은 지면을 아름다움으로 평가했고, 편집 디자인을 논증의 일부로 다루는 경우는 드물었다. 이 장은 판면, 글자 크기, 행간, 제목 체계를 구조의 문법으로 읽는다.',
      '이 관점에는 두 가지 이점이 있다. 서로 다른 책을 같은 틀에서 비교할 수 있고, 디자인 결정에 검증 가능한 이유를 줄 수 있다.',
      '선행 연구는 활자와 인쇄의 역사, 그리고 출판 공정 연구로 크게 나뉜다.',
      '행이 너무 길면 줄을 바꿀 때 다음 행을 놓치고, 너무 짧으면 문장이 잘게 끊긴다.',
      '편집 디자인의 가치는 정밀한 측정보다 체계적으로 생각하는 습관에 있다.',
    ],
    notes: ['읽기에서 주의의 배분에 관해서는 안구 운동에 관한 고전적 연구를 참조.', '소수의 예외는 학술 출판과 교재 디자인의 경계에 있다.', '표본은 저자가 고른 학술서 120종이다.'],
    list: ['판형: 책을 드는 방식과 한 쪽의 정보량;', '판면: 행 길이, 행 수, 여백;', '서체: 본문의 농도와 제목의 대비;', '주석: 근거와 본문의 거리.'],
    quote: '글자의 질서는 생각의 질서다.',
    table: { cap: '지면 위계의 지표', head: ['층위', '지표', '방법'], rows: [['판면', '행당 글자 수, 쪽당 행 수', '실측'], ['제목', '단계, 앞뒤 여백', '실측'], ['주석', '크기, 괘선, 번호', '육안']], src: '출처: 저자 작성.' },
    fig: '표본 도서의 평균 행 길이(2019–2025)', def: ['지면의 위계', '본문을 읽지 않고도 크기, 굵기, 여백, 위치만으로 알아볼 수 있는 구조.'],
    refs: ['안상수, 『한글 디자인』, 서울: 예시출판, 2019.', '김민수, 『편집 디자인』, 서울: 예시출판, 2021.', 'Smith, J. *Typography and Argument*. London: Example Press, 2022.'], refsTitle: '참고 문헌',
    after: '맺음말', afterP: '이 책의 초고는 삼 년 전에 완성되었다. 원고를 읽어 준 동료들에게 감사한다.',
  },
};

/** 編名前的「第 N 部分」（依各語言書籍慣例；藏文沒有固定寫法，照章排） */
const PART_PREFIX: Partial<Record<BookLanguage, string>> = {
  en: 'Part I', de: 'Teil I', fr: 'Partie I', es: 'Parte I', ru: 'Часть 1', uk: 'Частина 1', el: 'Μέρος 1', ar: 'الجزء ١', fa: 'بخش ۱', he: 'חלק 1',
  hi: 'भाग 1', sa: 'भाग 1', th: 'ภาค 1', vi: 'Phần 1', my: 'အပိုင်း ၁', km: 'ភាគ ១', ja: '第1部', ko: '제1부',
};

/** 樣稿涵蓋的語言（其餘書籍語言用英文樣稿檢查字體回退）。 */
export const INTL_SAMPLE_LANGS = Object.keys(LEX) as BookLanguage[];

/** 依語言組出與中文標準樣稿同結構的六份章稿（序、編、兩章、參考文獻、後記）。repeat 把正文段落重複幾輪做長稿。 */
export function intlSample(lang: BookLanguage, repeat = 1): { preface: string; part: string; ch1: string; ch2: string; refs: string; afterword: string } {
  const L = LEX[lang] ?? LEX.en!;
  const P = (i: number) => L.p[i % L.p.length]!;
  const more = (from: number) => Array.from({ length: Math.max(0, repeat - 1) * 3 }, (_, k) => P(from + k)).join('\n\n');
  const t = L.table;
  return {
    preface: `# ${L.preface}\n\n${L.prefaceP[0]}\n\n${L.prefaceP[1]}\n\n::: right\n${L.sign}\n:::\n`,
    part: `# ${PART_PREFIX[lang] ? PART_PREFIX[lang] + ' ' : ''}${L.part}\n\n${L.partIntro}\n`,
    ch1: `# ${L.ch1}

> ${L.quote}

## ${L.s1}

${P(0)}[^1]

${P(1)}

${P(2)}

${more(3)}

### ${L.s1a}

${P(3)}[^2]

| ${t.head.join(' | ')} |
| --- | --- | --- |
${t.rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}

${t.src}

${P(4)}

## ${L.s2}

${P(5)}

${L.list.map((x) => `- ${x}`).join('\n')}

::: 定義 ${L.def[0]}
${L.def[1]}
:::

${P(1)}[^3]

![${L.fig}](${SAMPLE_FIGURE}){width=82%}

$$W \\approx L \\times s \\times 0.3528$$

${P(2)}

### ${L.s3}

> ${L.quote}

${more(0)}

## ${L.summary}

${P(5)}

[^1]: ${L.notes[0]}
[^2]: ${L.notes[1]}
[^3]: ${L.notes[2]}
`,
    ch2: `# ${L.ch2}

## ${L.c2s1}

${P(3)}[^1]

${P(4)}

${P(0)}

${more(1)}

## ${L.c2s2}

${P(1)}

1. ${L.list[0]}
2. ${L.list[1]}
3. ${L.list[2]}

${P(2)}[^2]

## ${L.summary}

${P(5)}

[^1]: ${L.notes[0]}
[^2]: ${L.notes[1]}
`,
    refs: `# ${L.refsTitle}\n\n${L.refs.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n`,
    afterword: `# ${L.after}\n\n${L.afterP}\n\n::: right\n${L.sign}\n:::\n`,
  };
}
