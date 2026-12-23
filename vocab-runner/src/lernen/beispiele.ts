// Beispielmaterial zum Ausprobieren. Beide Texte sind für Vocab Runner geschrieben und laufen durch dieselbe
// Fragenerstellung wie hochgeladene Seiten.
export const SAMPLE_TEXTS: readonly { id: string; name: string; pages: readonly { name: string; text: string }[] }[] = [
  {
    id: 'beispiel-revolution',
    name: 'Französische Revolution',
    pages: [
      {
        name: 'Ursachen und Beginn',
        text: `Die Französische Revolution

Die Französische Revolution war ein politischer Umsturz in Frankreich. Sie begann 1789 und veränderte ganz Europa.

Vor der Revolution war Frankreich eine absolute Monarchie. Unter Absolutismus versteht man die Alleinherrschaft eines Königs. Ludwig XVI. war der König von Frankreich. Seine Frau Marie Antoinette galt als verschwenderisch.

Der Dritte Stand war die größte Gruppe der Bevölkerung. Zu ihm gehörten Bauern, Handwerker und Bürger. Viele Bauern hungerten, weil die Ernte 1788 schlecht ausgefallen war. Ursachen der Revolution waren hohe Steuern, Hunger und die Ungleichheit der Stände.

Am 5. Mai 1789 eröffnete Ludwig XVI. in Versailles die Generalstände. Die Generalstände waren eine Versammlung der drei Stände. Am 14. Juli 1789 stürmten die Bürger von Paris die Bastille. Die Bastille war ein Gefängnis in Paris. Der Sturm auf die Bastille führte zum Zusammenbruch der alten Ordnung.`,
      },
      {
        name: 'Von der Republik zu Napoleon',
        text: `Republik und Terror

Im August 1789 beschloss die Nationalversammlung die Erklärung der Menschenrechte. 1792 wurde Frankreich eine Republik. Ludwig XVI. wurde am 21. Januar 1793 in Paris hingerichtet.

Maximilien de Robespierre war der Anführer der Jakobiner. Die Jakobiner waren ein radikaler politischer Klub. Von 1793 bis 1794 dauerte die Schreckensherrschaft. Robespierre ließ viele Gegner hinrichten, um die Revolution zu schützen. Die Guillotine war ein Fallbeil für Hinrichtungen.

Napoleon Bonaparte (1769–1821) war ein General aus Korsika. Er übernahm 1799 durch einen Staatsstreich die Macht. 1804 krönte sich Napoleon in Paris selbst zum Kaiser. Der Code civil war ein einheitliches Gesetzbuch für alle Bürger. 1815 verlor Napoleon die Schlacht bei Waterloo. Die Revolution hatte das Ende der Ständegesellschaft zur Folge.`,
      },
    ],
  },
  {
    id: 'beispiel-weltkrieg',
    name: 'Kaiserreich und Erster Weltkrieg',
    pages: [
      {
        name: 'Vom Kaiserreich zum Krieg',
        text: `Das Deutsche Kaiserreich

Otto von Bismarck war der erste Reichskanzler des Deutschen Reiches. 1871 wurde das Deutsche Kaiserreich gegründet. Am 18. Januar 1871 wurde Wilhelm I. in Versailles zum Kaiser ausgerufen. 1890 entließ Wilhelm II. den Kanzler Bismarck.

Als Imperialismus bezeichnet man das Streben eines Staates nach Weltmacht. Die europäischen Großmächte rüsteten auf, weil sie einander misstrauten.

Der Weg in den Krieg

Am 28. Juni 1914 erschoss Gavrilo Princip in Sarajevo den Thronfolger Franz Ferdinand. Das Attentat von Sarajevo löste die Julikrise aus. Die Julikrise war eine diplomatische Krise im Sommer 1914. Der Erste Weltkrieg begann 1914. Ursachen des Krieges waren Bündnisse, Wettrüsten und Nationalismus.`,
      },
      {
        name: 'Krieg und Kriegsende',
        text: `Der Krieg an der Front

Der Erste Weltkrieg dauerte von 1914 bis 1918. Der Stellungskrieg war ein Kampf aus Schützengräben ohne große Geländegewinne. 1916 kämpften deutsche und französische Truppen bei Verdun. Rund 17 Millionen Menschen verloren im Ersten Weltkrieg ihr Leben.

1917 traten die USA in den Krieg ein. Die Seeblockade führte zu großem Hunger in Deutschland. Im November 1918 dankte Wilhelm II. ab. Am 11. November 1918 endeten die Kämpfe mit einem Waffenstillstand.

Der Versailler Vertrag war der Friedensvertrag mit Deutschland. Er wurde 1919 unterschrieben. Reparationen: Zahlungen des Verlierers für Kriegsschäden. Friedrich Ebert war der erste Reichspräsident der Weimarer Republik.`,
      },
    ],
  },
];
