# dotmodels — contexto e continuidade

Atualizado em 28 de novembro de 2026. **Revisão 31: dezessete modelos no visualizador principal `index.html`**, também disponível em `collection.html`. Três baleias aprovadas, vaquita, orca, grupo de imperadores (três juvenis e um adulto), lúcio, par Darwin, insulina, quatro proteínas adicionais, tubarão-baleia e três corais, incluindo Xenia pulsante. O usuário pediu a unificação e remoção do tamanduá. Todos entram com onda de 6 s enquanto se movem, nomes depois da onda e no máximo quatro marcos. Animais nadadores monocromáticos/azuis; proteínas ganham cores por componente depois da onda, com tags animadas. Corais ganham pigmentação local gradual própria. Vídeo específico para LinkedIn permanece preservado. O visualizador estático original está em `whales.html`. Detalhes e decisões recentes ao final. O nível 02 · Médio continua único; a azul recebeu refinamento autorizado nesta revisão, e franca/jubarte permanecem preservadas.


## Projeto e objetivo

- Pasta do projeto: `/home/veritas/dotmodels`.
- É um projeto separado do Skadi/Ghostty, cujo repositório fica em `/home/veritas/Mary`.
- Surgiu dos estudos de animais feitos com pontos para o fundo do terminal. Aqui o objetivo é construir modelos tridimensionais estáticos, mais detalhados e anatomicamente reconhecíveis.
- Não integrar estes modelos no terminal. Em 19/10, o usuário solicitou a animação de aparição na página HTML deste projeto independente; essa revelação está autorizada e implementada.
- O usuário prefere conversar em português e costuma avaliar o resultado visual por iterações.

## Decisões aprovadas pelo usuário

1. **Cada ponto é um vértice da superfície.** Os triângulos, as arestas, as normais e a ocultação usam os mesmos vértices do nível selecionado. Não usar partículas decorativas sobre uma superfície mais densa escondida.
2. Manter somente **02 · Médio (`spaced-2`)** para as três espécies. As versões 02.5 e 03 foram retiradas em 19/10 a pedido do usuário, junto com suas prévias. A coleção original densa também não deve ser restaurada. Os 12 arquivos JS/JSON/PLY/GLB foram preservados nessa remoção; na revisão 25, o usuário autorizou refinar apenas a azul, conforme registro ao final.
3. Evitar mudanças abruptas de densidade que criem divisões claras entre cabeça e tronco ou pontos amontoados nas pontas.
4. Priorizar anatomia observada em fotografias e referências: contornos naturais, pontas arredondadas, diferenças entre as espécies e nadadeiras com espessura e curvatura.
5. **Nas três baleias originais, cada olho é apenas um ponto**, um pouco maior e ligeiramente mais brilhante. Não voltar aos anéis de pálpebra, grupos de pontos ou olhos esculpidos. No visualizador atual: tamanho 1.65 vezes o comum, cor local multiplicada por 1.22 com limite 0.90; metadados `lid: []` e `style: 'single-point'`.
6. No visualizador estático original, agora `whales.html`, a pose permanece imóvel. O pedido de 23/11 criou a natação no estudo separado `swim.html`; após avaliar, o usuário aprovou a natação e autorizou sua integração no site pessoal. Ao abrir a página ou trocar de espécie, uma onda revela os pontos durante 6 segundos. Há controles Repetir onda, Pausar/Continuar e Mostrar tudo. A animação termina com o modelo completo; não há loop permanente ou natação.
7. O visualizador deve funcionar abrindo diretamente `index.html` pelo disco, via `file://`, **no Zen Browser**. Não exigir servidor local, conexão à internet ou alteração de configurações do navegador.

## Espécies e níveis atuais

| Identificador | Espécie | Nome |
| --- | --- | --- |
| `blue` | *Balaenoptera musculus* | Baleia-azul |
| `right` | *Eubalaena australis* | Franca-austral |
| `humpback` | *Megaptera novaeangliae* | Jubarte |

| Pasta | Passo-alvo na geometria normalizada |
| --- | --- |
| `spaced-2` | 0.1000 azul; 0.1250 franca/jubarte |

O catálogo original de baleias tem três malhas, uma por espécie; a biblioteca principal inclui também os experimentos listados na revisão 18. Os passos são distâncias na geometria, não pixels; projeção, curvatura e zoom alteram a distância aparente na tela. Os exports usam comprimentos de referência de 27 m para a azul, 16 m para a franca e 15 m para a jubarte. São interpretações artísticas de referências, não digitalizações ou medidas certificadas de indivíduos.

## Revisão 6: resultado aprovado

O pedido que motivou esta revisão foi refazer do zero as peitorais da jubarte e a baleia-azul inteira, evitando as faixas de densidade. As peitorais anteriores, inclusive a versão muito curvada em forma de foice, foram rejeitadas.

- **Jubarte:** peitorais reconstruídas como remos longos, com base relativamente larga, arco discreto, borda anterior lobulada, afunilamento gradual e ponta arredondada. Usam eixos Bézier em 3D e seções orientadas pela tangente, com torção moderada. As duas nadadeiras ficam em elevações diferentes. O corpo e a cauda foram preservados em sua definição de forma e receberam a nova amostragem.
- **Azul:** reconstrução completa em `tools/forms.py`, com rostro amplo e achatado em U, mandíbula baixa, contornos dorsal e ventral independentes, tronco alongado e afunilamento contínuo até o pedúnculo. Peitorais, lobos caudais e pequena dorsal posterior também são novos.
- **Franca:** forma anatômica preservada; distribuição de vértices atualizada pelo novo amostrador comum.
- **Distribuição:** comprimento de arco nos dois eixos, relaxamento tangencial e ajustes de triangulação. Foram removidos os multiplicadores de densidade na cabeça e as fileiras extras arbitrárias nas pontas. Olhos e marcos são vértices fixos; não se acrescenta uma fileira inteira para cada detalhe.
- **Contornos:** os pontos das bordas acompanham meridianos da superfície. Isso evita o serrilhado artificial causado por seções alternadas que não tocavam o contorno.
- **Visualização:** corrigido o vazamento de pontos do lado oposto. O antigo deslocamento constante em profundidade de recorte crescia excessivamente com a distância. O atual usa um pequeno deslocamento no espaço da câmera, além de ocultar pontos voltados para trás quando o modo de pontos internos está desligado.

Contagens aprovadas da revisão 6, úteis para identificar assets antigos:

| Espécie | 02 · Médio mantido |
| --- | ---: |
| Azul | 2292 |
| Franca | 3996 |
| Jubarte | 3305 |

As contagens são um registro desta revisão, não uma exigência para mudanças futuras solicitadas pelo usuário.

## Arquivos e responsabilidades

| Arquivo/pasta | Função |
| --- | --- |
| `index.html`, `viewer.js`, `style.css` | Visualizador WebGL offline e revelação em onda |
| `render.html`, `scene-lettering.js` | Cena sem painéis e nomes científico/popular desenhados dentro do canvas |
| `cover.html`, `cover.js`, `cover.css` | Composição para capa de LinkedIn, prévia responsiva e exportação PNG |
| `exports/linkedin/` | Três capas PNG prontas em 1584 × 396 |
| `content.en.js` | Textos ingleses de espécies e marcos, compartilhados pelo visualizador e pela galeria |
| `tools/anatomy.py` | Interpolação, operações numéricas e metadados das espécies |
| `tools/forms.py` | Anatomia nova da azul e peitorais novas da jubarte |
| `tools/sampling.py` | Distribuição de vértices, restrições de contorno, relaxamento e triangulação |
| `tools/build_variants.py` | Montagem das espécies, demais formas, olhos e exports |
| `tools/build_gallery.py` | Geração das páginas de comparação e referências |
| `models/variants/catalog.json` | Catálogo das três malhas mantidas |
| `models/variants/spaced-2/` | Arquivos JS, JSON, PLY e GLB por espécie |
| `previews/anatomy/` | Vistas de inspeção em pontos e faces |
| `previews/spacing/` | Malhas mantidas e capturas do visualizador |
| `docs/espacamentos.html` | Galeria da coleção, com três cartões e vistas adicionais |
| `docs/referencias.html` | Referências examinadas e decisões anatômicas |
| `README.txt` | Uso, formatos, estrutura e comandos |

As coordenadas usam X ao longo do animal, cabeça em X negativo, Y dorsal e Z lateral. Corpo, peitorais, lobos caudais e dorsal da azul são componentes fechados; as raízes dos apêndices intersectam o corpo. Não há união booleana para impressão 3D.

JS contém os arrays usados pelo visualizador, incluindo tamanho dos pontos. PLY e GLB contêm a geometria indexada em metros, normais e cores. Não há textura ou animação embutida. Os índices dos olhos constam nos metadados.

## Cuidados técnicos importantes

- Preservar os programas gráficos separados para pontos e para faces/arestas. Compartilhar o fragment shader com `gl_PointCoord` entre esses modos já causou uma tela vazia no Zen/Gecko, mesmo sem erro WebGL; um teste apenas no Chromium não detectava o problema.
- Preservar a abertura por `file://`: os modelos são carregados como scripts JS locais. Não substituir isso por um carregamento que dependa de permissões de `fetch` no disco.
- A revisão atual usa `?v=14` em `viewer.js` e `style.css`; os scripts dos modelos continuam em `?v=13`, pois não mudaram. Ao publicar outra revisão de assets, atualizar a versão de forma consistente.
- A geometria exportada e a ocultação devem continuar usando exatamente os vértices exibidos.
- No amostrador, manter as limitações de movimento axial durante o relaxamento, o acompanhamento das arestas ao fazer trocas de diagonais e as restrições dos contornos. Esses cuidados evitam colapso de pontos nas pontas e arestas com quatro faces.
- Em seções estreitas do corpo, arredondar para cima o número de divisões de cada quadrante pode comprimir demais os pontos. A implementação atual prefere o número inferior nesses quadrantes.
- Não inserir de novo duplicação de estações na cabeça ou listas de seções extras nas pontas para melhorar detalhes localmente; isso produzia as faixas rejeitadas pelo usuário.
- Não confundir efeitos da projeção nas silhuetas com a distância real entre os vértices. Conferir geometria e renderização.

## Revelação em onda — revisão 7

- Referência de implementação lida em `../Mary/extras/mary/overrides/shaders/ocean-dots.glsl`, função `introWaterVisibility`: colunas verticais da esquerda para a direita, com avanço de cima para baixo em cada coluna. O Mary não foi alterado.
- `replay()` projeta os vértices na câmera atual, organiza colunas de 24 px e calcula `birth = (column + row*0.80 + withinColumn*0.16) / columns`. Os tempos são enviados ao atributo WebGL 4; ficam fixos durante a passagem para evitar reaparições ao girar a câmera.
- Fade individual de 400 ms e uma crista breve turquesa; duração total de 10 s, incluindo 250 ms iniciais vazios. No fim, as cores aprovadas são restauradas.
- A malha completa permanece na etapa de profundidade, sem cor. Faces/arestas visíveis acompanham a revelação. Não desenhar a superfície completa antes dos pontos nem deixar vazar pontos do outro lado.
- Um único agendador requestAnimationFrame atende à interação e à revelação; para quando termina, pausa ou a aba fica oculta. A visibilidade da aba pausa o relógio.
- `window.dotmodels` expõe `state`, `select`, `setView`, `render`, `replay` e `finishReveal` para inspeção e testes. O estado temporal fica em `state.reveal`.
- `previews/reveal/` contém capturas do canvas nas etapas 0, 1.5, 3, 4.5 e 6 segundos. O teste de navegador verifica pixels efetivos, avanço da esquerda para a direita, reprodução automática, pausa, retomada e ausência de loop após a conclusão.

## Arestas e marcos sincronizados — revisão 8

- Pedido seguinte do usuário: mostrar brevemente as arestas na passagem da onda e revelar cada marco anatômico no momento de aparição de seu ponto.
- A crista já usada na cor dos pontos também controla as arestas reais da malha: surgimento suave em 160 ms, desaparecimento de 220 a 650 ms depois do nascimento local. A passagem automática usa `kind = 3`; a opção **Manter arestas** (`state.network`, `kind = 2`) conserva as linhas de inspeção após a onda. No fim da passagem normal, o draw de linhas para completamente.
- Os marcos começam ativados (`state.landmarks = true` e checkbox marcado). Os metadados contêm posições de referência aproximadas: ao carregar, cada marco recebe `vertex` e `position` do vértice existente mais próximo, sem modificar o asset ou criar pontos.
- A cada `replay()`, `mark.revealAt` é calculado a partir do mesmo array de nascimentos enviado ao GPU, usando o índice desse vértice. `placeAnnotations()` mantém o nome oculto até esse instante e aplica o mesmo smoothstep de 400 ms usado no ponto. Os nomes permanecem depois da onda e podem ser ocultados pelo checkbox.
- As constantes de atraso inicial, cauda temporal e fade são compartilhadas pelo shader e pelo agendamento dos marcos. Girar a câmera não recalcula os nascimentos; repetir a onda recalcula todos juntos.
- Os testes Chromium comparam pixels GPU com e sem a chamada de linhas para verificar que as arestas ficam restritas à crista e desaparecem ao final. Conferem cada marco antes e depois do instante de nascimento, nas três espécies, além do reinício e do checkbox. Zen também verifica os marcos nas fases vazia, parcial e completa.
- Verificação da revisão 8 concluída em 19/10: testes Chromium e Zen 1.23.3b aprovados, por `file://`, incluindo os três modelos, as arestas transitórias, marcos, pausa/repetição, exportação e layout móvel. Capturas intermediárias e móveis inspecionadas visualmente; a prévia da crista foi atualizada na revisão 9.

## Fluidez e duração — revisão 9

- Pedido: acelerar a passagem para **8 segundos** e deixá-la mais fluida.
- A posição horizontal de nascimento agora é contínua (`cell`), sem arredondamento por coluna: `(cell + row*0.80) / (columns+0.80)`, com `columns = max(1, largura/24)`. Isso elimina os saltos nas fronteiras de 24 px, conservando o avanço vertical.
- Atraso inicial de 180 ms, fade de pontos e marcos em 500 ms. Arestas entram em 200 ms e desaparecem entre 280 e 800 ms. A cauda temporal de 1 s garante que o último brilho desapareça dentro dos 8 s totais.
- Curvas quinticas com velocidade e aceleração contínuas nas extremidades. O fragment shader calcula a crista ao longo de cada aresta usando a idade interpolada, sem interpolar o brilho já calculado só nos vértices.
- Os textos do progresso só são atualizados quando mudam, evitando alterações DOM repetidas a cada quadro. As regras de pausa, sincronização dos marcos e parada do agendador são preservadas.
- Essas constantes substituíram os tempos históricos descritos nas revisões 7 e 8; a duração foi depois reduzida para 6 s na revisão 10.
- Verificação concluída: Chromium e Zen 1.23.3b passaram por `file://`, incluindo duração configurada de 8 s, reprodução até o fim, parada do agendador, arestas temporárias e marcos sincronizados nas três espécies. A captura de 4 s foi inspecionada visualmente. O teste Zen confere o avanço espacial da frente, pois o brilho temporário das arestas pode iluminar mais pixels do que o modelo completo somente em pontos.

## Velocidade, marcos e idioma — revisão 10

- Pedido: acelerar um pouco mais, aumentar as hastes dos marcos, tornar seus fundos transparentes e mudar os nomes para inglês. Duração escolhida: **6 segundos**, preservando a transição contínua e os fades da revisão 9.
- A interface inteira está em inglês: controles, estados, erros, acessibilidade, nomes, descrições e marcos. A galeria, o caderno de referências e README.txt também foram traduzidos. Conversar com o usuário em português continua sendo a preferência.
- `content.en.js` fornece a mesma tradução de espécies para o visualizador e o gerador de galeria. A tradução é aplicada em memória; não modifica os assets da geometria aprovada. Marcos: **Rostrum, Blowholes, Thorax, Caudal peduncle**.
- Os marcos têm alturas iniciais de 88/106 px em telas amplas e 64/82 px em telas estreitas. Se os nomes colidem, a haste é alongada em passos de 24 px. A base continua exatamente no vértice projetado; nas bordas, somente o texto é deslocado horizontalmente. O traço começa abaixo do texto e ambos os fundos permanecem transparentes.
- Os rótulos são ocultados quando o ponto está fora do viewport ou quando falta espaço acima dele. Replay, pausa e surgimento sincronizado usam os mesmos instantes dos pontos.
- As capturas atuais usam 0, 1.5, 3, 4.5 e 6 s. `previews/reveal/blue-3s-details.png` é a prévia intermediária com os marcos. Os testes conferem idioma, nomes, fundos transparentes, alturas e legibilidade sem sobreposição na largura móvel.
- Verificação da revisão 10: Chromium e Zen 1.23.3b passaram por `file://`; capturas desktop, móvel e intermediária inspecionadas visualmente. Os nomes não se sobrepõem na largura móvel de 390 px e os fundos dos rótulos são transparentes. Os 12 arquivos de modelos retidos continuam com os mesmos SHA-256 da geometria aprovada.

## Nomes digitados — revisão 11

- Pedido: os nomes devem aparecer em onda como alguém digitando em um terminal, em vez de um fade fluido. Aplicado aos nomes dos marcos e ao nome da espécie no cabeçalho.
- A primeira letra surge quando a onda alcança o vértice do marco; as demais entram em passos de 55 ms. O nome da espécie começa após o atraso inicial de 180 ms. Letras têm opacidade total, com cursor retangular que acompanha o trecho digitado e desaparece ao completar.
- `prepareTypewriter()` guarda o nome em `data-full-text` e cria `.typed-text`; `typeName()` calcula o prefixo a partir do relógio da onda. Não há timers independentes nem animação CSS permanente. Pausar, repetir e Show all controlam texto e geometria juntos.
- Um pseudo-elemento invisível reserva o espaço do nome completo, mantendo a posição dos rótulos e das hastes durante a escrita. Apenas a haste conserva o fade suave, via `--stem-opacity`; o fundo permanece transparente.
- O texto fica completo ao final dos 6 s e o cursor é removido. Nomes não voltam a digitar por girar a câmera, redimensionar a janela ou alternar a visibilidade dos marcos.
- Verificação concluída no Chromium e no Zen 1.23.3b por `file://`: prefixos parciais, letras em passos discretos, pausa, reinício, conclusão, remoção do cursor e posição estável dos rótulos passaram. Capturas de digitação e layout móvel inspecionadas. A prévia `previews/reveal/terminal-typing.png` mostra o efeito no Zen.

## Nomes dentro da renderização — revisão 12

- Esclarecimento do usuário: o uso final não terá o visualizador. O nome precisa fazer parte da própria renderização, com o nome científico em latim seguido do popular em outra fonte.
- Removido o nome duplicado no cabeçalho. `scene-lettering.js` desenha os nomes em textura transparente e os compõe no framebuffer WebGL depois dos pontos. Eles passam a fazer parte do PNG exportado; não são rótulos HTML sobrepostos.
- Primeiro surge o nome científico em serifada itálica (Georgia/Times), depois o popular em inglês, em monoespaçada. Ambos usam fontes locais, letras inteiras a cada 55 ms, cursor retangular e o mesmo relógio de pausa/replay da onda. A segunda linha começa 200 ms após o intervalo reservado à primeira.
- O nome conserva o espaço completo durante a digitação. A textura só é atualizada quando texto, fonte ou tamanho mudam. A cena reserva 108/130 px inferiores para evitar sobreposição dos nomes com a baleia; projeção dos marcos e nascimentos usam a mesma área restante do modelo. A distância vertical inicial da câmera usa 4.6 para acomodar as peitorais da jubarte.
- `render.html` é a página mínima sem painéis, cabeçalho nem controles ocultos, com a mesma cena e os marcos existentes. Abre por `file://` e aceita `?species=blue`, `right` ou `humpback`. O link **Open scene only** segue a espécie selecionada. `viewer.js` torna a ligação com os controles opcional; mantém a API `window.dotmodels`.
- Os marcos anatômicos continuam como a camada HTML transparente existente; a mudança para pixels no canvas se aplica aos dois nomes da espécie. Não há animação ou texto embutido nos exports de geometria PLY/GLB.
- Verificação concluída no Chromium e no Zen 1.23.3b por `file://`. Os testes distinguem os pixels da baleia dos pixels dos nomes, verificam a ordem latim/popular, passos discretos, pausa, cursor, PNG, três espécies e a página sem controles. Capturas desktop e móvel inspecionadas: texto sem sobreposição e peitorais enquadradas. Os 12 assets mantidos conferem com os SHA-256 anteriores.

## Capa do LinkedIn — revisão 13 (estado atual)

- Pedido em 13/11: uma versão do render que fique bonita como capa do LinkedIn. Adotado o formato de perfil pessoal: **1584 × 396 px**, PNG abaixo de 8 MB. Dimensões e formatos conferidos na ajuda oficial: https://www.linkedin.com/help/linkedin/answer/a568217.
- `cover.html` abre por `file://`, exibe a composição, permite escolher entre as três espécies, repetir a onda e salvar o PNG. Os três arquivos prontos ficam em `exports/linkedin/`. O visualizador aponta para a capa da espécie selecionada.
- Fundo azul-escuro, área esquerda livre para a foto de perfil, nomes no alto e baleia à direita. O latim permanece em serifada itálica e o nome popular em inglês monoespaçado, dentro do framebuffer. A capa omite os marcos anatômicos para privilegiar a silhueta; eles continuam disponíveis nas páginas existentes.
- `cover.js` define `DOTMODELS_COMPOSITION`: câmera em perspectiva (-.34 de yaw, .32 de pitch), área útil 1158 × 262 a partir de (368,112), letras a partir de (378,30) e diâmetro de ponto de 3.2 px. `viewer.js` ajusta a câmera a todos os vértices com margem de 9%, evitando cortar as peitorais e a cauda. O ponto do olho conserva seu multiplicador de tamanho.
- A composição usa coordenadas de 1584 × 396 e DPR de renderização 1. A prévia é escalada por CSS; redimensionar a janela ou usar uma tela de alta densidade não altera o arquivo exportado. **Save PNG** completa a onda antes de salvar. A entrada continua com seis segundos, arestas temporárias e digitação sincronizada; não há animação embutida no PNG.
- `scene-lettering.js` aceita posicionamento/tamanho opcionais; a cena normal mantém seu layout anterior. Os programas de pontos e superfícies continuam separados. Os 12 assets aprovados permanecem intactos.
- `node tests/check_spacing_browser.cjs --covers-only` verifica e atualiza os três PNGs. O teste completo também confere a capa; o teste Zen valida as três espécies e o tamanho do canvas em tela móvel com DPR 2. Verificado em 13/11 no Chromium e no Zen 1.24.2b; capturas desktop/móvel e os PNGs inspecionados visualmente.

## Imagem DNA / baleia — direção atual, 23 de novembro de 2026

- O usuário descartou os outros experimentos de baleias e proteínas e pediu **somente uma edição de `dna-whale-v02-refined.png`**: baleia centralizada e barras do fundo apenas um pouquinho mais escuras. Não aplicar a redução de brilho à baleia. Sem texto.
- Entrega única: `exports/experiments/dna-whale/dna-whale-centered.png`, **2172 × 724**, tamanho nativo do ImageGen integrado, sem ampliação. Baleia inteira reposicionada para o centro, conservando a pose e o grafismo da referência; fundo ligeiramente mais escuro. Inspecionada visualmente, aguardando avaliação do usuário.
- Original de referência preservado: `exports/experiments/dna-whale/dna-whale-v02-refined.png`. Prompt integral e proveniência em `prompt-centered.txt` e `generation-centered.txt`, na mesma pasta.
- Por solicitação explícita do usuário, os demais arquivos dos experimentos DNA foram removidos, incluindo a pasta `exports/experiments/dna-protein/` e os dois scripts `tools/render_protein_ascii.cjs` e `tools/render_protein_reading.cjs`. Não retomar essas séries descartadas como direção atual.
- A limpeza se limita aos experimentos DNA. Modelos, visualizadores e capas do projeto permanecem disponíveis.

## Natação experimental — revisão 14, 23 de novembro de 2026

- O usuário pediu explicitamente um agente paralelo para animar a natação das três baleias existentes, buscando realismo, **somente no visualizador por enquanto**. Inicialmente, a integração no site pessoal dependia de avaliação. **Na revisão 15 o usuário aprovou a natação e autorizou a integração**, além de pedir mais movimento nas peitorais da franca e da jubarte.
- `swim.html` é a página de inspeção, acessível pelo link **Swimming study** em `index.html`. A página inicia a natação com o modelo completo; permite escolher espécie, pausar/retomar, reiniciar o ciclo, percorrer a fase e ajustar a velocidade de reprodução de 0.25× a 1.5×. Vistas, órbita, zoom, pontos/faces/arestas, marcos e captura PNG continuam funcionando. O visualizador original continua com revelação finita e sem loop permanente.
- `swim-motion.js` fornece o rig opcional. A curvatura cresce para o pedúnculo e a cauda oscila verticalmente, com rotação dos lobos caudais aproximadamente em quadratura com o deslocamento. O tronco anterior quase não se deforma; as peitorais fazem ajustes discretos no ombro, sem ondulação de borracha. Há compensação pequena de pitch/heave do corpo, sem deslocamento pelo cenário. A câmera acompanha implicitamente o animal para inspeção.
- Ciclos: azul 5.3 s, jubarte 4.4 s, franca 5.8 s a 1×. Os dois primeiros aproximam médias publicadas por Gough et al. (2019); o da franca é escolha artística conservadora, sem alegação de medição da espécie. Forma da batida, amplitude e sincronização são uma interpretação informada, não simulação hidrodinâmica ou captura de movimento. Referências primárias e limites em `docs/swimming.txt`.
- A integração da tangente preserva o comprimento do eixo posterior. As seções são rotacionadas; flukes e peitorais usam as partes existentes dos metadados. Coordenadas animadas e normais recalculadas alimentam exatamente os mesmos buffers de pontos, faces, arestas e ocultação. Marcos seguem seus vértices. Todos os assets JS/JSON/PLY/GLB permanecem intocados; exports de malha continuam na pose original.
- Relógio único de natação no agendador existente; pausa na aba oculta. `prefers-reduced-motion` abre o estudo pausado. API de inspeção: `dotmodels.swim`, `state.swim`, `setSwimPlaying(bool)`, `setSwimPhase(0..1)`.
- Validação: testes específicos Chromium e Zen 1.24.3b passaram por `file://`, com três espécies visíveis, pausa/retomada, poses diferentes, layout móvel e ausência de erros WebGL. Checagens numéricas confirmam fechamento do ciclo, normais unitárias, coordenadas de repouso preservadas e deformação local limitada (arestas aproximadamente 0.84–1.16 do comprimento original). Capturas de poses, faces e pontos inspecionadas em `previews/swimming/`; relatório em `verification.json`. A suíte completa existente também passou no Chromium e Zen: revelação, arestas transitórias, digitação, marcos, exports, galeria, três capas e layout móvel. Resultado aguardando avaliação do usuário.
- O site **In:Veritas** é independente, em `/home/veritas/in-veritas`, com documentação própria `Agents.MD`. A integração da natação foi autorizada pelo usuário na revisão 15 e é feita separadamente no projeto do site. Preservar a separação dos renderizadores e dos assets; a fonte do rig de natação é `swim-motion.js` neste projeto.

## Peitorais mais ativas e aprovação — revisão 15, 23 de novembro de 2026

- O usuário **aprovou a natação** da revisão 14, autorizou sua integração no site pessoal e pediu mais movimento nas nadadeiras da franca-austral e da jubarte. Interpretado como maior excursão das peitorais; a cinemática do corpo e da cauda aprovada foi preservada.
- Em `swim-motion.js`, `flipper` da franca passou de 0.030 para **0.090 rad** e da jubarte de 0.075 para **0.140 rad**. Azul continua em 0.035 rad. São amplitudes de controle da rotação rígida no ombro; continuam a mesma forma temporal, fase, âncoras e períodos. Não foi introduzida deformação nas pontas.
- `swim.html` carrega `swim-motion.js?v=15`; renderer e CSS continuam em revisão 14, pois não precisaram mudar.
- Validação focada Chromium passou nas três espécies, incluindo continuidade, normais, malha de repouso, limites de deformação, controles, órbita e layout móvel. Comparação de 121 fases confirmou azul numericamente idêntica e mudança zero nos vértices do corpo/cauda das outras espécies. A excursão vertical das pontas cresceu cerca de 2.4× na franca e 2× na jubarte. Registro em `previews/swimming/pectoral-r15-verification.json`; novas capturas inspecionadas.

## Referências já examinadas

A lista completa, com as limitações dos estudos, está em `docs/referencias.html`. Principais referências da revisão atual e dos estudos anteriores:

- [Glenn Ostle / Ikelite — Gray Whales, Blue Water](https://www.ikelite.com/blogs/advanced-techniques/gray-whales-blue-water-photographing-humpback-whales-in-moorea): fotografias 01, 07 e 03 examinadas na revisão 6; vistas frontal e lateral das peitorais da jubarte.
- [Marjorie Cohen / Ikelite — Moorea](https://www.ikelite.com/blogs/customer-photos/featured-customers-marjorie-cohen-moorea): grupo de jubartes, peitorais, garganta e cauda.
- [Digital Life / Johnson Martin — Model 93A, blue whale](https://sketchfab.com/3d-models/model-93a-blue-whale-mesh-51a1e06a393b4817bf5cdbc484a4cddc): renderização examinada para a forma da azul. Não foi importada uma malha de terceiros.
- [Phillip Colla / Oceanlight — Blue whale](https://www.oceanlight.com/log/the-blue-whale-largest-animal-on-earth.html): fotografia subaquática 03027, especialmente rostro, lábios e crista.
- Pranchas e descrições NOAA, NAMMCO e Australian Museum, além das referências anteriores de olhos e vídeo documentadas na página de referências.

Não afirmar que um vídeo foi assistido ou uma malha 3D foi aberta quando só foi examinada uma fotografia ou renderização. As fotos e vídeos de terceiros não são redistribuídos no projeto.

## Regeneração e verificação

Executar a partir de `/home/veritas/dotmodels`, quando houver mudanças que justifiquem regenerar os modelos:

```sh
python3 tools/build_variants.py
python3 tools/build_gallery.py
python3 tests/check_spacing.py
python3 tests/check_anatomy.py
python3 tests/check_distribution.py
node tests/check_spacing_browser.cjs --anatomy
node tests/check_spacing_browser.cjs
node tests/check_zen_browser.cjs
```

Os geradores e testes Python usam a biblioteca padrão. O teste Chromium usa Playwright e o teste Zen usa Node 22+ com WebDriver BiDi e um perfil temporário separado do perfil do usuário.

Ferramentas disponíveis na máquina durante a revisão 6, a confirmar se o ambiente mudar:

- Node: `/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`.
- Playwright: `/home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright`; pode ser indicado por `PLAYWRIGHT_MODULE`.
- Zen: `/home/veritas/.tarball-installations/zen/zen`; pode ser indicado por `ZEN_BINARY`.

Os testes conferem topologia fechada e orientada, pertencimento dos pontos às faces, consistência PLY/GLB/JS, olhos, proporções, distribuição de vizinhos, revelação progressiva, pixels visíveis, modos de exibição, imagens da galeria e comportamento da interface. Os testes de proporções não certificam precisão biológica: também inspecionar visualmente perfil, topo, frente, cabeça e perspectiva.

Na entrega da revisão 6, os testes Python, Chromium e Zen passaram. Em 19/10, a revisão 7 passou novamente nos testes de geometria, anatomia, distribuição, Chromium e Zen 1.23.3b com WebGL nativo, abrindo por `file://`. A revelação foi conferida por capturas e contagem de pixels (0 → 1.933 → 4.160 → 5.268 → 6.202 no Chromium, em 0/3/5/7/10 s), além da execução automática completa e parada do agendador. As três malhas, os modos de inspeção, os exports, a interface móvel e as 12 imagens da galeria passaram. Os 12 arquivos de modelos mantidos conferem com os SHA-256 anteriores à limpeza.

## Continuidade do trabalho

- A geometria da revisão 6 e a revelação da revisão 7 foram aprovadas. A revisão 8 acrescentou arestas temporárias e marcos sincronizados; a revisão 9 reduz a duração a 8 segundos e suaviza a passagem, conforme solicitado. A revisão 10 passa para 6 segundos, traduz a interface e afasta os rótulos com hastes mais altas e fundos transparentes. A anatomia permanece preservada.
- Usar a revisão 6 como ponto de partida para os próximos pedidos; não voltar às peitorais rejeitadas nem à azul antiga.
- Alterações futuras devem manter coerentes geradores, modelos exportados, metadados, prévias e documentação.
- Não alterar o repositório Skadi como efeito colateral de uma tarefa em dotmodels.
- Se o ambiente só permitir escrita em `/home/veritas/Mary` e `/tmp`, preparar as alterações numa área temporária e usar o mecanismo de autorização do ambiente para copiar o resultado para esta pasta. Essa limitação é do ambiente, não um requisito do projeto.
- A área temporária da revisão 6 foi arquivada em `/tmp/dotmodels-revision6-work-finished`; referências locais e arquivos temporários podem desaparecer. O projeto nesta pasta e sua documentação são a fonte persistente de continuidade.
- Este arquivo chama-se `agents.md`, em minúsculas, conforme solicitado pelo usuário. Atualizar o registro quando novas decisões forem aprovadas.


## Coleção adicional — sete modelos e movimentos, 23 de novembro de 2026

O usuário solicitou explicitamente agentes paralelos para criar vaquita, orca,
Pomacanthus imperator juvenil e adulto, Esox lucius, insulina e tamanduá-bandeira,
com trabalho paralelo nas animações. A coleção foi concluída para avaliação no
visualizador; não foi incorporada automaticamente ao site pessoal.

- Abrir `collection.html` por file:// no Zen. `collection-render.html` mostra
  a cena sem painéis; ambas aceitam `?species=<id>`. Links adicionados ao
  visualizador original e ao estudo de natação.
- IDs e contagens finais de vértices: vaquita 1946, orca 2590,
  emperor-juvenile 4528, emperor-adult 4500, pike 2723, insulin 4700,
  giant-anteater 2896. Assets JS/JSON em `models/experiments/<id>/`.
- `collection-viewer.js` e `collection.css` mantêm o estudo separado. Mesmo
  princípio de pontos de superfície e triângulos compartilhados por faces,
  arestas e ocultação. Ponto padrão 2.7 px; iluminação mínima permite ler as
  superfícies escuras. O usuário pode ajustar intensidade e tamanho.
- `new-model-motion.js` lê partes e pivôs dos metadados. Cetáceos têm batida
  vertical da cauda, peixes lateral, tamanduá marcha articulada com três pés
  apoiados e insulina rotação rígida. O arquivo não modifica os assets de
  repouso; posições e normais animadas alimentam os mesmos buffers gráficos.
- O estudo abre com o modelo completo e em movimento; Replay wave pausa o
  movimento para inspeção da revelação. Movimento reduzido abre pausado.
  Os controles permitem fase, velocidade, órbita, faces, marcos, PNG e JSON.
- A insulina usa a estrutura experimental PDB 1MSO, uma molécula A+B de
  51 resíduos e suas três pontes dissulfeto. É um traçado de backbone, não
  uma superfície molecular exata nem dinâmica molecular. A interface informa
  referência molecular, sem unidade de comprimento animal.
- Geradores: `tools/build_new_mammals.py`, `tools/build_new_fish_protein.py`.
  Fontes, decisões anatômicas e limites em `docs/new-collection.txt`,
  `docs/new-mammals.txt`, `docs/new-fish-protein.txt` e `docs/new-model-motion.txt`.
- Validação final: Chromium e Zen 1.24.3b por file://, sete modelos visíveis,
  diferentes fases, pausa/retomada, layout móvel sem transbordamento e zero
  erros WebGL/JavaScript. Inspeção visual de pontos e faces nas prévias dos
  dois agentes; coleção desktop/móvel conferida no Zen. Testes numéricos de
  81 fases confirmam ciclos fechados, normais unitárias, repouso preservado
  e movimentos limitados. Tamanduá preserva segmentos rígidos e três apoios.
- Testes: `tests/check_new_mammals.cjs`, `tools/new_fish_protein_preview.cjs`,
  `tests/check_new_model_motion.cjs`, `tests/check_collection_zen.cjs`.
  Resultados/capturas em `previews/new-mammals/`, `previews/new-fish-protein/`,
  `previews/new-model-motion/`, `previews/collection/`.
- As três baleias aprovadas, seus assets e o renderer original foram
  preservados. O site em `/home/veritas/in-veritas` tem documentação própria:
  revisão 6 acrescenta marcos transitórios/hover e corrige o salto final da
  marca digitada. Não confundir as revisões e os renderizadores dos projetos.


Em 23/11, o usuário não encontrou os novos modelos na página original.
`index.html` e `swim.html` passaram a ter o link **7 new models + motion**
no cabeçalho, direcionando para `collection.html`. A galeria antiga permanece
acessível nos links de apoio. Não mesclar os modelos novos ao seletor das
três baleias sem atualizar também o renderer.


## Direção monocromática e detalhe — revisão 16 / coleção adicional 2

Em 23/11 o usuário pediu que tudo fosse monocromático em branco/cinza, rejeitou
as formas novas como pouco naturais, pediu mais detalhe e água/ligantes na
insulina. Depois pediu movimento semelhante a dinâmica molecular.

- `viewer.js` e `collection-viewer.js` agora calculam brilho neutro; não sobra
  matiz na onda, no rim ou nas faces. Fundo preto, `scene-lettering.js` branco/
  cinza e paleta neutra em `style.css`/`cover.css`. Geometria e bytes dos três
  modelos aprovados continuam intactos. PNGs antigos são registros anteriores;
  os visualizadores e novos exports seguem a nova direção.
- Os novos geradores exportam R=G=B. As espécies mantêm diferenças de padrão
  como anéis, manchas e faixas por intensidade, não por cor.
- Peixes: cabeça/boca/opérculo e raios das nadadeiras definidos; lúcio com
  mandíbula separada, abertura bucal e linha lateral. Contagens: imperador
  juvenil 6282, adulto 6182, lúcio 4876. Fontes e escolhas em
  `docs/new-fish-protein.txt`.
- `tools/build_insulin_detail.py` é a fonte atual da insulina; a função
  `insulin()` no gerador de lote antigo delega para `build_insulin()`.
  Mantém uma molécula A+B de 1MSO, cadeias laterais, três pontes S–S, um Zn e
  29 oxigênios de águas selecionadas do cristal. Não há ligante orgânico no
  arquivo depositado; o contexto do Zn é parcial. Águas não recebem H inventado.
  Fonte original preservada, IDs/coordenações/seleção em manifesto.
- Insulina: 18337 vértices, 10 ranges com `category` backbone, sidechain,
  disulfide, water, ion e coordination. 405 átomos pesados de proteína usados
  como fonte. Fontes e limites em `docs/insulin-detail.txt`.
- O rig molecular de `new-model-motion.js` combina rotação de 28 s com pequenos
  campos coletivos cíclicos e oscilações nas águas livres. É animação
  ilustrativa, não trajetória de MD calculada. `setMolecularFluctuations(bool)`
  invalida a pose mesmo pausada; desativar conserva rotação rígida. Os arrays
  experimentais de repouso permanecem intactos.
- A interface da proteína oferece Molecular fluctuations, Side chains,
  Crystal waters e Zinc and coordination. A visibilidade é atributo por vértice
  compartilhado pelos programas de pontos e superfícies: camadas ocultas não
  continuam ocultando a geometria por profundidade. Pontes S–S permanecem.
  JSON conserva o modelo completo, PNG registra a seleção atual.
- A câmera da insulina usa raio constante incluindo solvente e margem de
  movimento, evitando recorte ou zoom oscilante durante a rotação. O enquadramento
  é calculado uma vez no carregamento; zoom manual continua disponível.
- Cache das páginas: style/viewer/lettering 16, collection/new-model-motion 2,
  assets experimentais 2. O site pessoal em `/home/veritas/in-veritas` é separado
  e não recebeu automaticamente os novos animais nesta revisão.

- Mamíferos refinados: vaquita 3724, orca 4290 e tamanduá 4999 vértices.
  Vaquita/orca têm cranio/mandíbula, boca e espiráculo definidos na superfície,
  dorsais/peitorais/flukes redesenhados. Tamanduá recebeu nova cabeça/orelha,
  volumes de ombro/peito, membros/punhos mais delgados e cauda descendente
  irregular. Partes e pivôs de animação foram preservados. A revisão final
  da cauda/patas substitui a primeira captura refinada de 5877 vértices.

- Verificação final da revisão 16: Chromium nos seis animais (pontos, faces,
  poses, cores) e Zen 1.24.3b nos sete modelos, com duas fases, controles,
  layout móvel, filtros moleculares, flutuações ligadas/desligadas e ausência
  de erros. Todos os pixels WebGL, incluindo fundo e nomes, são neutros.
  As páginas originais index/swim/render também passaram no Zen. As três
  cópias JS originais ainda conferem byte a byte com as preservadas no site.
  Capturas desktop/móvel e normal/zoom da proteína inspecionadas.
- `tests/check_insulin_detail.py` confere proveniência, águas/Zn, escala,
  conectividade, topologia e monocromia. `tests/check_new_model_motion.cjs`
  passou nos sete modelos finais, em 81 fases por modelo. Flutuações moleculares
  mantêm variação máxima de contatos Zn abaixo de .008 Å e S–S abaixo de .030 Å;
  são limites verificados da animação gráfica, não validação física de MD.
  Resultados em previews/collection/verification-zen.json,
  previews/new-model-motion/verification.json e previews/insulin-detail/.


## Biblioteca unificada e revisões anatômicas — revisão 17

- O usuário pediu todos os modelos numa página e remoção do tamanduá. `index.html`
  e `collection.html` apresentam os mesmos dez modelos. `whales.html` conserva o
  inspetor estático anterior; `collection-render.html?species=<id>` suporta todos.
  Não recolocar o tamanduá. O gerador, rig e assets dele foram removidos.
- `collection-viewer.js` usa `swim-motion.js` aprovado para blue/right/humpback e
  `new-model-motion.js` para os demais. Carrega os assets originais no local, sem
  regenerá-los ou copiar sua geometria. `content.en.js` traduz metadados originais.
- Seleção e Replay wave revelam os pontos durante 6 s enquanto a pose se move.
  As arestas aparecem só na crista; os nomes científico/popular são digitados
  depois da onda. Scrub e Show all mostram a forma completa; reduced motion
  elimina animações de abertura e movimento. `scene-lettering.js` aceita relógio
  posterior à onda opcional; páginas antigas preservam seu comportamento.
- No máximo quatro marcos são escolhidos por modelo, com nomes em inglês e
  hastes transparentes sobre vértices animados reais. Insulina prioriza cadeias
  A/B, ponte dissulfeto e Zn; o painel explica também cadeias laterais e águas.
  Ocultar uma camada molecular oculta seu marco. Nenhum asset da insulina mudou.
- Orca foi reconstruída do zero. O usuário aprovou a direção nova e pediu testa
  uniforme, dorsal menor e mancha ocular maior. Vaquita recebeu máscara ocular
  irregular e menor intensidade. Não reintroduzir um melão saliente.
- Imperadores têm formas específicas por idade. Lúcio recebeu manchas, dentes
  discretos no interior da boca e olhos proporcionais. Darwin preto/branco é a
  variedade de Amphiprion ocellaris; são dois indivíduos no mesmo estudo.
- Olhos dos animais menores: o usuário pediu anatomia/proporção/posição melhores,
  depois rejeitou íris/reflexos/detalhe excessivo. Direção atual: versões reduzidas específicas de cada espécie, estudadas em
  fotos próximas. Juvenil com crescentes laterais, adulto discreto na máscara,
  lúcio com íris proporcionalmente maior, Darwin com aro pequeno escuro; vaquita
  com pequena amêndoa dentro da máscara e orca com ponto discreto. Contraste
  próximo ao da cabeça, sem reflexos ou aro claro uniforme. Essa exceção não altera
  a regra dos olhos das três baleias originais.
- Imperadores e lúcio mantêm membranas com ondulações mais evidentes. O usuário
  rejeitou os parâmetros novos de renderização: size 2.2 e opacity .90 globais,
  shader/iluminação originais de viewer.js, sem cáusticas novas. Nomes no canvas
  voltaram à Georgia científica original. Não acrescentar cores ao visualizador.
- Lúcio tem `Cruise` e `Predatory dart`: preparar, arrancar, frear e retornar num
  ciclo de 14 s. `setMotionVariant()` e `?motion=darting` escolhem a alternativa.
- Casal Darwin troca posições em 3D a cada 7.2 s, ciclo de 14.4 s. Caudas com
  períodos próprios 2.4/1.8 s e bursts desfasados. Enquadramento fixo por variante;
  não medir a extensão por quadro e causar zoom oscilante.
- Insulina permanece exatamente a mesma estrutura/rig aprovados. O usuário
  autorizou cores por componente apenas num vídeo/GIF de divulgação LinkedIn.
  Rascunho de post e mídia ficam em `exports/linkedin-protein/`; nunca publicar
  automaticamente. Descrever flutuações atuais como ilustrativas: o objetivo
  futuro é visualizar trajetórias/movimento molecular com renderização leve,
  não afirmar que calculamos dinâmica molecular ou benchmarks não medidos.
- O site pessoal é separado. Revisão 9 em `/home/veritas/in-veritas` usa Geist Mono + Geist Sans
  escolhidas pelo usuário; mar persistente nas páginas internas foi mantido. As novas espécies não foram
  automaticamente integradas ao fundo pessoal. Comparação de fontes definitiva
  em `/home/veritas/in-veritas/docs/typography/font-comparison.png`.

Contagens finais da revisão 17 (depois da correção de visibilidade dos olhos):
blue: 2292, right: 3996, humpback: 3305, vaquita: 3752, orca: 7746, emperor-juvenile: 6278, emperor-adult: 6064, pike: 6548, clownfish-darwin-pair: 6012, insulin: 18337.

Verificação da revisão 17: dez modelos no Zen 1.24.3b por file://, pixels
monocromáticos, pose em duas fases, variante darting, máximo quatro marcos,
filtros moleculares e viewport desktop/móvel aprovados. Layout desktop usa
painéis laterais roláveis para não estender o canvas abaixo da janela.
Testes numéricos dos sete rigs novos passaram novamente após os olhos finais.
Capturas dos olhos em pontos, orca/vaquita, par e molécula inspecionadas.
JS das três baleias continua idêntico às cópias aprovadas no site pessoal;
assets JS/JSON e builder da insulina continuam idênticos ao início desta rodada.
Relatórios: previews/collection/verification-zen.json e
previews/new-model-motion/verification.json.

Olhos finais da revisão 17: fotos e decisões específicas em
docs/fish-eye-references.json, docs/fish-revision3.txt e docs/new-mammals.txt.
Partes não oculares dos modelos preservadas; nenhuma alteração às três baleias
originais nem à estrutura/rig aprovados da insulina. Parâmetros globais antigos
restaurados a pedido do usuário, sem impedir movimentos aprovados.

Vídeo LinkedIn revisado: 1080×1080, 60 fps, 20 s. Começa monocromático, uma
linha revela cinco cores por componente e seis rótulos são digitados/apagados
em pares. Hastes seguem vértices animados reais (cadeias A/B, ponte A7–B7,
Zn D501, oxigênio de água B511, contato His B10). Fonte e cores desta peça
são independentes do site. Exportação reproduzível em
tools/export_linkedin_protein.cjs e tools/linkedin-protein/.

Verificação após os olhos individuais e a restauração dos parâmetros: suite
Zen 1.24.3b passou nos dez modelos (file://, monocromia, natação, variante
do lúcio, filtros moleculares, limites de quatro marcos e layout móvel).
Rigs passaram em 81 fases cada. Insulina JS/JSON/builder conferidos por hash.


## Orca, grupo de imperadores e novas proteínas — revisão 18

Pedido de 24/11, executado em paralelo pelos agentes de geometria, movimento e
proteínas. Catálogo público de treze entradas: blue, right, humpback, vaquita,
orca, emperor-family, pike, clownfish-darwin-pair, insulin, human-myoglobin,
whale-myoglobin, rvfv-nucleoprotein, hantaan-gn. index.html e collection.html
permanecem iguais; collection-render.html usa a mesma lista. Links antigos
emperor-juvenile/emperor-adult abrem emperor-family. Assets individuais seguem
como fontes do grupo; não são duas entradas adicionais do seletor.

- Orca reconstruída novamente, agora com referência de adulta feminina:
  cabeça contínua, pedúnculo longo, dorsal/peitorais e manchas novas. 6156 pontos.
  Referências e decisões em docs/new-mammals.txt. Vaquita não foi modificada.
- Par Darwin: corpos aprovados conservados; dorsal contínua, anal/caudal
  arredondadas e três faixas revistas após estudo de Amphiprion ocellaris.
  Movimento conserva trocas/bursts e acrescenta inclinação para cima/baixo.
  6736 pontos. Fontes: docs/clownfish-anatomy-r3.txt.
- Imperadores: geometria por idade revisada, adulto com faixas longitudinais,
  juvenis com círculos brancos. tools/build_emperor_family.py combina um adulto
  e três juvenis em 23720 pontos. Movimento de grupo em 24 s com trajetórias
  próximas, respostas desfasadas, corredores de profundidade separados e
  ondulação das membranas. É composição visual solicitada, não alegação de
  cuidado parental/cardume natural dessa espécie.
- Quatro marcos do grupo: Juvenile, Adult, Juvenile white circles, Adult stripes.
  Cada marco exporta vertex e member. Carregadores DEVEM preservar o vertex
  explícito; category=life-stage não é uma categoria de parts e não deve
  desviar o marco para um ponto de outro peixe.
- Lúcio: sequence é o padrão tanto no site quanto no visualizador. Ciclo 24 s
  de cruzeiro, arrancada para a frente, desaceleração e retorno nadando.
  Cruise continua alternativa; links antigos motion=darting são aliases de
  sequence. Enquadramento fixo, sem teletransporte no fechamento do ciclo.
  Contratos e verificações: docs/fish-school-motion.txt.
- Novas proteínas experimentais: mioglobina humana 3RGK (variante depositada
  K45R/C110A, identificada no nome), mioglobina de cachalote 1A6M, nucleoproteína
  N de RVFV 3LYF cadeia A e ectodomínio Gn de Hantaan 5OPG cadeia A. Representam
  somente coordenadas observadas; lacunas não são inventadas. Heme, oxigênio,
  açúcar, outros grupos cristalográficos e águas vêm dos respectivos arquivos.
  Fontes, seleção e limites: docs/protein-collection.txt e source/ por modelo.
- protein-motion.js é o helper separado para motion.kind=protein. Instanciar
  DotmodelsProteinMotion; não passar esses modelos pelo ramo antigo da insulina.
  Flutuações são ilustrativas, não simulação MD calculada. Insulina mantém
  estrutura e movimento aprovados. Categorias adicionais cofactor e ligand
  têm controles próprios; as categorias ausentes ficam ocultas.
- Renderizador preserva size 2.2 / opacity .90 e luz original. Não aumentar
  pontos para compensar enquadramento dos grupos. O site usa sua paleta Blue/Mono,
  Geist e luz suave já aprovadas. Não levar o sweep colorido do vídeo ao site.

O site pessoal foi preparado em /tmp/in-veritas-revision11 a partir do commit
591996f. A instalação usa cópias com hashes, sem depender deste diretório em
runtime. Verificar as treze entradas antes de instalar; documentação própria
em /home/veritas/in-veritas/Agents.MD. As três baleias originais e a insulina
aprovada permanecem preservadas.

Validação da revisão 18 no projeto: Zen 1.24.3b passou nas treze entradas,
por file://, duas poses, pixels neutros, quatro rótulos, ciclo do lúcio, filtros
moleculares, layout móvel e páginas originais. Relatórios numéricos verificam
geometria/fontes e movimento dos quatro novos modelos moleculares, escola
sem interseção nos quadros amostrados e ciclos contínuos. A insulina conserva
posições e normais bit a bit em 101 fases, com flutuações ligadas e desligadas.
Capturas finais da orca, par, imperadores e proteínas foram inspecionadas.

Integração pessoal revisão 11 também passou nos cinco relatórios (catálogo,
modelos Chromium, regressão da página, tema e Zen), com as mesmas treze entradas.
Amostras móveis, do grupo e das proteínas inspecionadas. Proveniência e helpers
conferidos byte a byte antes da instalação.


## Correção de cruzeiro e apresentação molecular — revisão 19

Pedido posterior do usuário substitui explicitamente a restrição antiga de
cores somente no vídeo: proteínas agora ganham cores também no visualizador
e no site, depois de terminar a onda. Animais permanecem monocromáticos ou
azul suave conforme o tema. Não trocar fontes nem tamanho global dos pontos.

- Lúcio: manter exatamente Steady cruise, incluindo orientação e enquadramento.
  A variante padrão sequence passa a um ciclo de 12,4 s: cruzeiro, avanço curto
  de 0,46 unidade entre 5,2–5,85 s com uma caudal extra e abertura da mandíbula,
  depois cruzeiro. Sem percurso oval, virada, preparação longa ou nado de ré.
  O referencial acompanha o avanço; recentrar em tela não é recuar na água.
  A variante cruise continua disponível como comparação sem o gesto.
- Casal Darwin: troca por elipse de altura/profundidade em 36 s (18 s por troca),
  dentro de um referencial que avança. Não gira cada peixe 360° ao redor do par.
  Cabeça segue a velocidade física, com pitch suave derivado dessa direção.
  Batidas de cauda proporcionais à distância: 15 e 20 por ciclo.
- flowAt(time) / flowFrame dão coordenadas físicas e de tela, velocidade,
  cameraCenter e dados de cada membro. scene-drift.js usa a translação da
  câmera desde o nascimento de cada grão: água não gira colada ao peixe.
  Só pike/par recebem água no inspetor; site conserva as partículas dos outros
  animais. Proteínas não recebem partículas ambientais.
- protein-presentation.js/.css são apresentação compartilhada, copiada ao site.
  Depois dos 6 s iniciais, uma faixa diagonal larga e suave colore componentes
  em 4,4 s; ordem é fixada no repouso e não se inverte quando a molécula gira.
  Não é a mesma crista de arestas da primeira onda. Paleta vem do vídeo:
  cadeias A/B ciano/rosa, S–S amarelo, água verde, metal violeta; proteínas novas
  distinguem backbone/sidechain e cofatores/ligantes com cores adicionais.
- Após a cor, tour de etiquetas em pares: haste cresce até o vértice animado,
  pequeno círculo pulsa, título/detalhe digitam e apagam antes do par seguinte.
  São no máximo duas visíveis. Quatro marcos principais por modelo continuam;
  insulina inclui os sites Water B511/His B10 do vídeo como etapas extras do tour.
  Sem nova geometria nem átomos adicionados. Camadas ocultas ocultam seus tags.
- Relógio componentElapsed compartilha pausa/visibilidade. Replay, troca e
  retorno Home reiniciam onda/cor/tour; a marca Gabriel/In:Veritas não repete.
  Reduced motion mostra cores e um par completo estático. Show all também
  completa as cores. O tour funciona no render sem painéis e no site azul/Mono.
- O exportador do vídeo mantém sua composição separada. A nova apresentação
  fica inativa quando DOTMODELS_COMPOSITION está definido; mídia aprovada não
  foi reexportada nem sobrescrita. Insulina e outras malhas mantidas byte a byte.

Site correspondente: revisão 12, preparado a partir de 8a8ef92. Testes novos
check-presentation.cjs e check-fish-behavior.cjs no site exercitam ambos os
renderers. A suite Zen agora espera cores somente nas proteínas; as fases do
lúcio não podem ser exatamente 1/4 e 3/4 do ciclo de 12,4 s para testar poses
diferentes, pois ambas coincidem com a mesma fase do steady cruise de 3,1 s.

Validação final da revisão 19 em 24/11/2026: testes numéricos de grupos/rigs
aprovados; 118 poses de cruzeiro do lúcio correspondem ao rig aprovado,
insulina conserva 202 hashes de poses. Chromium conferiu os dois renderers:
mesmos pixels/enquadramento do Steady cruise, avanço/mandíbula, troca do casal,
água independente, cinco passagens de cor, tags presas aos vértices, apagamento,
pausa, replay, Home, temas, móvel e reduced motion. Zen 1.24.3b passou nas treze
entradas do inspetor e do site, incluindo mar persistente e hover/backspace.
Catálogo e regressão Chromium das treze entradas do site também passaram.
Capturas de peixe, pares, proteínas e mobile inspecionadas. Relatórios focados
arquivados em previews/presentation/; capturas completas no site previews/r12/.
Malhas, protein-motion.js e swim-motion.js não mudaram. Helpers compartilhados
conferidos byte a byte antes da instalação local, sem deploy público.


## Refinamento de natação, dorsal e apresentação — revisão 20

Pedidos posteriores substituem o trajeto sem giro da revisão 19: o usuário
quer o casal novamente em círculos, com mais propulsão corporal. Também pediu
ataque menos robótico do lúcio, abertura maior, cor lenta e tags próximas como
no vídeo, dorsal da vaquita conferida, zoom por trás do texto e nomes próximos.

- Vaquita: tools/build_new_mammals.py reduz em 12% somente a dorsal ACIMA do
  dorso local; não usar a altura máxima do ombro como base dessa comparação.
  Referência visual FAO Marine Mammals of the World p.190, além da NOAA.
  3736 pontos/7440 faces. Todos os vértices/normais/cores/tamanhos de partes
  não dorsais são exatamente iguais ao checkpoint ac6347b. Raiz preservada.
- Lúcio: mesmo cruzeiro aprovado fora do gesto de 5,05–6,43 s. Ciclo 12,4 s,
  avanço .46, onda lateral no tronco posterior/cauda, pequeno desvio do corpo,
  gape .34 rad (antes .09), retorno amortecido. Mandíbula e dentes inferiores
  giram juntos; malha de repouso não muda. Não adicionar volta orbital ao lúcio.
- Casal: órbita inclinada completa de 14,4 s, raio 2,2, trocas a cada meia-volta.
  Cabeça tangente à velocidade real. Corpo flexiona desde atrás do opérculo,
  curvatura de direção e batidas mais fortes; 14/18 ciclos por órbita, ritmos
  próprios proporcionais à distância e reforçados nos bursts. Integração por
  Simpson e interpolação Hermite mantêm fase/frequência coerentes sem degraus.
  Água suspensa permanece no mundo enquanto o par passa por ela; nenhum giro
  artificial dos grãos junto com os peixes. Outras partículas são preservadas.
- Proteínas: .45 s de espera depois da onda, varredura horizontal de 7,2 s,
  linha discreta como no vídeo. A varredura usa a largura PROJETADA da molécula,
  não a janela inteira: modelos pequenos não recebem toda a cor de uma vez.
  shader componentBounds + helper prepare() compartilham a projeção efetiva.
  Tags começam em 7,9 s, continuam em pares, com escrita/apagamento; caixas
  ficam perto de seus vértices, com desvio de colisões e limites móveis.
  Modelos/rigs moleculares aprovados, cores de animais e mídia do vídeo intactos.
- Site correspondente: revisão 14 (base 0adcd07), com orca no grupo central
  das baleias e fit amplo; vaquita +16%, imperadores +25%, lúcio +28% no quadro
  inferior. Esses fatores mudam a câmera, não pontos/tamanho global/brilho.
  Viewport WebGL é a tela TODA; projeção desloca a área de enquadramento inferior.
  Zoom pode passar por trás da marca/nav transparentes, sem retângulo de corte.
  Nome dos compactos acompanha o contorno inferior renderizado, centralizado,
  com limites de tela. Água, profundidade, tags e nome usam a mesma câmera.

Referências e limites em docs/refinement-r20.txt. O vídeo de referência real
foi examinado por quadros, não usado como textura. As trajetórias são artísticas,
não simulação hidrodinâmica. O vídeo LinkedIn aprovado não foi reexportado.

Validação final da revisão 20 em 24/11/2026: check_fish_groups e
check_new_model_motion (pike, casal e vaquita) aprovados. Os 41 hashes do
cruzeiro original do lúcio e 202 poses da insulina permanecem iguais; 110 poses
fora do gesto correspondem ao cruise. Sete vistas da vaquita e detalhes dos
olhos passaram no Chromium. Zen 1.24.3b passou nas treze entradas do inspetor.
As suítes focadas do site --fish-only, --presentation-only e --layout-only
passaram: ambas as renderizações, cores reais no GPU, tags próximas/animação,
cruzeiro e mandíbula, órbita/água, zoom atrás do nav, nomes, partículas,
intro/móvel/landscape e reduced motion. Catálogo e Zen do site também passaram.
Capturas inspecionadas. Relatórios focados arquivados em previews/refinement;
capturas completas na pasta previews/r14 do site. Check-site/check-theme e a
regressão Chromium completa são históricos, não reexecutados nesta revisão.
Helpers compartilhados idênticos; somente a malha da vaquita foi alterada.


## Orca refinada e referências clicáveis — revisão 21

Pedido: pequeno refinamento anatômico da orca agora no quadro grande; nomes
animais abrem Wikipedia, proteínas abrem a fonte da estrutura, seta abaixo
perto do render. Usuário aceitou PDB em lugar de UniProt: site mostra PDB.
OrcaRebuild revisão 5: focinho/mandíbula mais cheios, peitorais arredondadas e
mais espessas, ponta da dorsal arredondada, pedúnculo comprimido e lobos caudais
mais largos. Passo .095 preservado: 6260 pontos / 12496 faces. Olhos simples,
paleta monocromática, tamanho/brilho global dos pontos e rigs preservados. Só a orca muda.
Fonte visual NOAA e mapeamento PDB/UniProt em docs/references-r21.txt.

Site correspondente revisão 15: referências estão no catálogo local; nomes e
PDB continuam desenhados e digitados no WebGL, com uma âncora HTML transparente
sobre o texto para clique/teclado. PDB após o nome comum. Wikipedia no nome
científico e popular do animal. Links abrem nova aba com noopener/noreferrer.
Seta de próximo ao lado da legenda, abaixo do modelo, com alvo de 48 px.
Legenda/links ficam estáveis durante natação automática para facilitar clique;
recalculam posição no zoom/rotação/pan/resize/troca. Mantidos perto do render.

Validação em 24/11/2026: orca fechada/orientada, normais unitárias, sete vistas
Chromium e 81 fases de nado aprovadas (arestas .783–1.219 do repouso).
Catálogo validou 13 malhas e hashes. Suíte --references-only passou por 13
cliques externos reais interceptados no teste, Enter, Next durante nado,
referência só após digitação, 12 casos responsivos (320/390/844 px), navegação
e reduced motion. --layout-only passou intro, 13 modelos, zoom, quatro amostras
de partículas, desktop/mobile/landscape. Zen 1.24.3b passou os 13 modelos com
links PDB finais, nado, temas, hover/apagamento, mar persistente e mobile.
Capturas inspecionadas. Testes históricos --fish-only/--presentation-only e
check-site/check-theme não foram repetidos nesta revisão. Instalação local,
backup /tmp/in-veritas-before-r15, sem publicação. Rigs e helpers idênticos.


## Captura do lúcio, tubarão-baleia e corais — revisão 22

Pedido atual: expansão oral menos robótica, tubarão-baleia grande, Euphyllia
glabrescens fluorescente e Corallium rubrum vermelho com pólipos na corrente.
O nome taxonômico correto é Corallium, apesar de “corallum” no pedido.

- Lúcio mantém malha, ciclo de 12,4 s, avanço e cruzeiro aprovados. Cinco
  envelopes defasados abrem mandíbula, elevam crânio, expandem bochechas,
  deprimem garganta e abrem região opercular. Sem mandíbula telescópica.
  Dentes acompanham seu osso; retorno posterior persiste após fechar a boca.
  Fonte anatômica, limites e testes: docs/pike-feeding-r22.txt.
- Tubarão-baleia: asset próprio e DotmodelsWhaleSharkMotion, nado lateral
  12 s, boca terminal larga, cinco fendas por lado, cauda vertical assimétrica.
  Site usa enquadramento immersive como as baleias. docs/whale-shark.txt.
- Corais: assets próprios e DotmodelsCoralMotion. Esqueleto rígido; tecidos
  respondem a correntes com defasagem entre base e ponta, sem girar a colônia
  inteira como uma proteína. docs/coral-motion.txt registra estudos e limites.
- coral-reveal.js usa colorOrder ligado à anatomia, não à tela. Após os 6 s
  iniciais há .65 s de espera e 8,6 s de pigmentação dos ramos/tentáculos,
  com elevação luminosa discreta na transição; sem faixa de varredura.
  Replay e seleção reiniciam cor; pausa e aba oculta congelam o relógio.
  Show all completa as cores. Mesmo shader de profundidade/vértices reais.
- Catálogo tem 16 entradas. Os três novos IDs são whale-shark,
  euphyllia-glabrescens e corallium-rubrum. No máximo quatro marcos.
  Malhas existentes e tamanho/brilho global dos pontos permanecem preservados.
  Site revisão 16 recebe cópias verificadas e mantém referências/PDB/Next.

Validação final em 24/11/2026: testes numéricos do lúcio mantêm 41 poses
aprovadas de cruzeiro, 110 comparações fora da captura e 202 poses de insulina.
Tubarão-baleia passou 121 fases e nove vistas Chromium; corais passaram 97
fases por modelo, com esqueleto fixo e normais finitas/unitárias. Catálogo
confere 16 entradas, sorteio uniforme, hashes, contagens e raio dos rigs.

Chromium passou regressão de 16 modelos/Next/cores/hover/tema, links nativos e
layout desktop/mobile/landscape. A suíte marine final verifica os dois
renderers: cor inicialmente neutra, quatro estágios de pigmentação, ordem
anatômica estável ao girar, seis poses da boca do lúcio, replay, retorno Home,
mobile e reduced motion. Zen 1.24.3b passou as 16 entradas finais no site e
no inspetor, sem erros JS/WebGL. Capturas finais inspecionadas. Relatórios
focados no site previews/r16/ e cópia em dotmodels/previews/marine-r22/.
Regressões completas/links/layout antecedem o ajuste final de amostragem
dos ramos e verde da Euphyllia; marine, catálogo e ambos os Zen foram repetidos
após esses ajustes. Check-site/check-theme históricos não foram repetidos.

Contagens finais: whale-shark 6791; euphyllia-glabrescens 11948;
corallium-rubrum 21746. Nenhum asset anterior foi regenerado nesta revisão.
Pontos de todos os modelos continuam vértices da superfície de ocultação.
Helpers e modelos do site conferidos byte a byte com a origem.


## Correntes individuais, alimentação e trajetórias — revisão 23 / site 17

Pedido: corais mais fluidos/independentes, boca aberta com interior no tubarão,
manchas brancas, tags informativas do ocellaris, captura sutilmente mais macia
no lúcio, imperadores alternando frente/trás/cima/baixo e reagindo entre si.

- coral-motion.js usa espinhas articuladas e hierarquia pólipo→braço→pínula.
  Metadados spine/stationParameters/sides/motionParent/motionSeed nos parts
  precisam acompanhar o helper. Não carregar assets antigos com rig novo.
  Mesmo repouso, cores, tamanhos, triangles e colorOrder; corrente em rajadas
  pseudoaleatórias suaves, determinística no ciclo de 24 s. Esqueleto/raízes fixos.
- Whale shark r2: 7512 pontos, cavidade integrada com 649 vértices internos;
  motion.feeding.closedDeltas transforma a mesma superfície entre fechada e
  aberta. Abertura máxima em 3,6 s, fecha em 8,8 s, ciclo de 12 s. Palato/piso/paredes reais
  participam da profundidade. Manchas locais reforçadas sem pontos maiores.
- new-model-motion: grupo com ciclo de 32 s, trajetórias 3D individuais e antecipação dos
  vizinhos; heading e batidas acompanham velocidade, flowFrame integra água.
  Adulto e 3 juvenis continuam comparação artística, não cuidado parental.
  Lúcio: envelopes arredondados, onda gular pequena, recuperação posterior
  tardia. Cruzeiro, avanço, malha do lúcio e nado do casal preservados.
- Par Darwin só muda landmarks/metadados: Spinous dorsal fin, Pectoral fin,
  White body bar, Rounded caudal fin. Dois em cada indivíduo, vertex/partName
  exatos. Seletores dos dois renderers mantêm estes quatro diretamente.
- Catálogo ainda com 16 entradas, Geist/cores/onda/hover/partículas/links/Next
  mantidos. Referências em docs/behavior-r23.txt e docs específicos dos modelos.
  Bases: dotmodels 82791ed e site 9f681ab; stage /tmp/in-veritas-revision17.

Validação final desta revisão: corais passaram 97 fases, com todas as ligações
preservadas e movimento local em cada tentáculo, pólipo, braço e pínula;
tubarão-baleia passou 121 poses e testes de profundidade da cavidade. Lúcio
preserva 41 poses de cruzeiro e 110 quadros fora da captura; insulina mantém
202 poses aprovadas. Escola mantém separação entre volumes orientados e
fechamento contínuo do ciclo. Detalhes numéricos em docs/behavior-r23.txt.

Chromium passou behavior/detail nos dois renderers e layout das 16 entradas,
com desktop, mobile, landscape, zoom, partículas, Home e hover/apagamento.
Zen 1.24.3b passou as 16 entradas no site e no inspetor, por file://, sem erros
JS/WebGL. Capturas de boca aberta/fechada, superfície, corais, escola e marcos
inspecionadas. Relatórios em previews/r17/ no site e previews/behavior-r23/
no dotmodels. Suítes completas históricas de modelos, cliques externos,
check-site/check-theme e marine de cores não foram repetidas nesta revisão.
Helpers compartilhados, assets e hashes de proveniência conferidos.
Instalação local com backup /tmp/in-veritas-before-r17; sem publicação externa.


## Pontos dos juvenis e expansão dos corais — revisão 24 / site 18

25/11/2026. O usuário aprovou as trajetórias dos imperadores, mas rejeitou o
aspecto denso dos pontos juvenis. Agora o juvenil usa passo .18 em vez de
.116: 2450 vértices por indivíduo e 13367 no grupo. Mesmas funções anatômicas,
cores e tamanhos de sprites; só a amostragem muda. Adulto idêntico e
new-model-motion.js preservado byte a byte. Não tornar a unir os pontos
juvenis em faixas contínuas. Detalhes em docs/juvenile-dots-r24.txt.

Whale shark motion r3: peitorais com atraso suave da base à ponta; corpo e
cauda respondem à abertura da boca, com leve pitch, roll e deslocamento
vertical. Mesma cavidade, manchas, asset de 7512 pontos, ciclo e enquadramento.
flowAt reflete o deslocamento vertical, mantendo a câmera longitudinal e as
poucas partículas. Não se trata de uma simulação hidrodinâmica medida.

Euphyllia asset r3: aparência comercial Dragon Soul, mesma espécie. Cinco
cabeças e 140 tentáculos, comprimento médio +26,3%; bases violetas, flancos
ouro/âmbar e pontas verde-lima. 22832 vértices / 45040 faces. Corallium r3:
18 ramos e 29 pólipos, 30258 vértices / 53716 faces; novos ramos curtos com
raízes nos ramos existentes. coral-motion.js e coral-reveal.js preservados;
articulação independente, esqueleto rígido e pigmentação local gradual.
Fontes e limites em docs/coral-motion.txt e docs/whale-shark.txt.

Validação: 81 poses dos juvenis/grupo e regressão das trajetórias aprovadas;
97 fases por coral, paleta, número de cabeças/ramos e ligações; 121 poses do
tubarão, cavidade, movimento das peitorais e continuidade. Catálogo confere
16 entradas, hashes e enquadramento. Chromium: antes/depois dos juvenis e
suíte --refinement-only nos dois renderers, boca em cinco fases/duas vistas,
quatro estágios de cor, correntes, mobile, replay e reduced motion. Zen 1.24.3b:
16 modelos no site e inspetor, partículas, links, hover/apagamento e mar.
Capturas inspecionadas; relatórios em previews/r18/ no site e
previews/refinement-r24/ no dotmodels. Suítes gerais Chromium antigas não
foram repetidas; interface, navegação, proteínas e demais modelos intactos.

Bases: dotmodels b79a994 / site d40907f. Stage /tmp/in-veritas-revision18,
backup /tmp/in-veritas-before-r18. Instalação local; sem publicação externa.


## Coleção ampliada e anatomia — revisão 25 / site 19

25/11/2026. Dezessete entradas, com Xenia umbellata: 25 coroas em cinco
ramos, 41.910 pontos e oito tentáculos pinnados por pólipo. Ciclo de 36 s,
fases individuais, reabertura lenta e corrente secundária suave. Rosa/lilás
clareado em 9%. Pesquisa e vídeo observado: docs/xenia-motion.txt.

Euphyllia Dragon Soul: grupos próximos de 7 + 5 adultos, mais um broto
lateral, 326 tentáculos e 52.124 pontos. Esqueleto basal 1,65× e bifurcação
1,70× mais espessos; bases variam em raio e altura. Corallium foi restaurado
exatamente à versão 24 menor: 18 ramos, 29 pólipos e 30.258 pontos. Não
restaurar a expansão rejeitada de 36 ramos. Mantidos quatro marcos e
pigmentação gradual local, distinta do efeito das proteínas.

Azul: refinamento explicitamente autorizado da malha 02 · Médio, com as
mesmas funções anatômicas e passo 0,100 em vez de 0,125. Agora são 3.546
vértices, sem aumentar sprites ou olhos. Home scale 1,16; ciclo de 5,3 s
com cauda e peitorais mais expressivas e cabeça estável. Os oito arquivos
de geometria e as 121 poses comparadas da franca/jubarte ficaram idênticos.
Esta autorização substitui a antiga preservação byte a byte apenas para a
azul. 241 poses, topologia e exports verificados; docs/blue-refinement.txt.

Tubarão-baleia: câmera quase lateral (yaw −0,52; pitch 0,16), área do modelo
7,5% da altura da tela mais acima no site. Correção das nadadeiras soltas:
raízes curvas entram no corpo, acompanham sua deformação e só as regiões
distais flexionam independentemente. 7.702 pontos; corpo, cavidade, manchas
e alimentação preservados. Teste contra os triângulos reais verifica todas
as nove inserções no repouso e em 121 fases. Não são ligações desenhadas
sobre um espaço vazio. Docs/whale-shark.txt explica as referências e limites.

Lúcio: ciclo de 15,5 s, primeiro avanço em 8,25 s, após onda e nome.
Cruzeiro contínuo e captura aprovados preservados. Vaquita: contraste maior
em cinzas, sem alterar geometria, olhos ou tamanhos dos pontos.

Proteínas: nomes principais sem IDs. meta.subtitle contém UniProt e PDB
(e variante K45R/C110A quando aplicável). Os dois renderers usam
subtitle || name e a mesma duração de digitação. Subtítulo clicável aponta
à estrutura PDB usada, sem terceira linha duplicada. Geometria molecular
intacta; builders reproduzem os novos metadados. Galeria também usa subtítulos.

Home e Next usam createPool com Fisher–Yates, uma aparição por modelo em
cada rodada, sem repetição na virada. Voltar Home ou clicar Home ativo
reinicia onda/movimento/nomes com outro modelo, sem repetir a introdução
Gabriel Vérité/In:Veritas. Etc explícito e query species continuam válidos.
O mar permanece o mesmo ao navegar entre as páginas internas.

DotmodelsDrift(gl, {fullViewport:true}) cria no site um volume de água com
16 trilhas escalonadas, profundidades, tamanhos e velocidades variadas por
toda a tela, inclusive com proteínas. Usa hoverTime e aparece durante a
onda; respeita pausa e reduced motion. Partículas distantes são ocultadas
pelo mesmo depth buffer do modelo. O inspetor conserva cinco trilhas pelo
modo padrão. Não restringir a água da Home a animais ou ao espaço do render.

Capas: exports/linkedin-collection/index.html no repositório dotmodels.
São 17 individuais e quatro composições, cada uma em 1584 × 396 e 3168 × 792,
renderizadas diretamente das malhas animadas, com espaço para a foto do
perfil. Sem texto embutido. Manifesto e 24 snapshots preservam as fontes e
hashes usados; teste offline verifica os 42 PNGs. Reprodução por
node tools/export_linkedin_collection.cjs no dotmodels. Exports e post/vídeo
de proteína anteriores permanecem separados e preservados.

Chromium --home-r19-only passou duas rodadas reais de Next, Home, reload,
Etc, câmeras, cores, pulsação, subtítulos, água na tela inteira, mobile e
reduced motion nos dois renderers. Pool: 100 seeds × seis rodadas. Links
reais e teclado também verificados. Catálogo confere 17 assets e hashes.
Após os últimos assets, --shark-attachments-only passou as duas páginas,
com boca fechada/aberta/recuperação e vistas de superfície lateral/superior.
Relatórios do site: previews/r19 e previews/verification-catalog.json.
Relatórios numéricos: previews/{blue-refinement,corals,xenia,whale-shark}
no dotmodels. As suítes históricas check-site/check-theme não foram repetidas.

ZeroTier: http://10.147.19.205:8081/ para o site; porta 8080 para Dotmodels
e galeria de capas. Também funciona em 172.22.140.16 nas mesmas portas.
Serviço transitório dotmodels-zerotier.service, sem exposição WAN. Reinício
e limitações em docs/zerotier-serving.txt. Abertura file:// preservada.

Validação final: Zen 1.24.3b passou as 17 entradas do site por file:// e
as 17 do inspetor pelo endereço ZeroTier, além dos visualizadores antigos
por file://. Sem erros JS/WebGL; natação, cores, controles, hover/apagamento,
partículas, mar e mobile conferidos. Azul ampliada cabe em 390 px nas duas
fases extremas. Galeria final passou 42 PNGs e 24 hashes de snapshots.
Capturas do ciclo do tubarão e folha de contato inspecionadas visualmente.
Previews finais arquivadas em dotmodels/previews/home-r25/.


## Site pessoal — revisão 20 (25/11/2026)

O site /home/veritas/in-veritas recebeu ajustes próprios, sem mudar modelos
ou rigs deste repositório. Preto padrão, partículas depois da onda, dica em
Geist Mono com fade após dois segundos, nomes mais baixos e fora do menu.
Removidos Next/Pause/Reset; aleatório só no reload, retorno Home repete o mesmo
modelo. Faces do site só gravam profundidade; o preenchimento cinza de 3,5%
foi removido. Câmera do tubarão no site: yaw −0,86/pitch 0,16; o inspetor daqui
conserva seu ângulo. Blog/About têm templates e quatro renders reais locais.
As escolhas anteriores de pool/tema azul descritas acima são históricas e
foram substituídas no site. Consultar Agents.MD e docs/site-r20.txt do site.
Chromium e Zen passaram os 17 modelos e layouts; assets e animações originais
foram conferidos sem alterações. Endereço ZeroTier permanece na porta 8081.


## Esqueleto curto / site 21 — revisão 26

25/11/2026. Euphyllia Dragon Soul r5 encurta somente o suporte calcificado:
extensão vertical 4,09597 → 2,89425 unidades (−29,34%), mantendo grossura e
variabilidade. 51.632 pontos / 101.792 triângulos. Todas as 12 cabeças adultas
e seus 47.952 vértices moles permanecem idênticos à r4; 7+5 adultos e
326 tentáculos. Broto lateral sobe 0,35 unidade e sua raiz acompanha a
bifurcação compacta. Reduzidas estações do esqueleto proporcionalmente ao
comprimento, sem comprimir sua densidade. coral-motion/reveal e Corallium
não mudaram. Fonte: tools/build_corals.py; check_corals.cjs passa 97 fases
por coral. Comparação em previews/corals/short-skeleton-verification.json.

No site pessoal, revisão 21 substitui a seleção da revisão 20: voltar Home,
clicar Home ativo ou reload sorteiam da pool de 17, sem repetição até fechar
a rodada; sessionStorage conserva a pool na aba. Sem seta e sem repetir a
intro na navegação. Só proteínas ganham superfície cinza sutil durante as
cores. Tags do site entram/escrevem/apagam mais devagar; proteínas e corais
usam a cor da parte apontada. Helpers de tags do inspetor ficam preservados.
Blog Torch atualizado; capas/vídeo LinkedIn arquivados permanecem intactos.
Consultar Agents.MD e docs/site-r21.txt em /home/veritas/in-veritas.


## Estudos de Euphyllia e tags sequenciais — revisão 27 / site 22

25/11/2026. euphyllia-study.html oferece cinco colônias alternativas e três
estudos de ramo/cabeça únicos. 01–05: 3/5/2/6/4 ramos principais e
16/22/13/20/21 cabeças; 06–08: 64/96/128 tentáculos longos com maior
definição e resposta individual à corrente. Escolhas, medidas e reprodução
em docs/euphyllia-studies.txt; catálogo em models/studies/euphyllia/.

O modo Skeleton oculta tentáculos/discos/bocas e deixa o esqueleto neutro
para comparar ângulos. Há três vistas, slider de 24 s, replay e galeria de
miniaturas renderizadas das malhas reais. Carrega por file://, sem servidor
ou dependências novas. Link em index.html e collection.html. ZeroTier:
http://10.147.19.205:8080/euphyllia-study.html

A Euphyllia r5 atual continua no catálogo principal e no site. As oito
variantes são opções para avaliação, sem substituir o modelo nem entrar na
pool de 17. Não regenerar os assets atuais para testar estas variações.
coral-motion.js adiciona flexScale/flutterScale/framingPadding opt-in e
especiesId para classificar os estudos; os defaults dos corais atuais são
iguais. Builder separado tools/build_euphyllia_studies.py.

Novo anatomy-overlay.js, idêntico ao helper do site 22: animais e corais
terminam a onda inteira antes das tags. A sequência automática mostra uma
única tag por vez, escreve, segura 2,6 s, apaga e desvanece; pausa de 0,5 s
entre tags. Depois dos quatro marcos, encerra. Hover repete a sequência;
sair apaga suavemente, drag oculta. Hastes acompanham o vértice real; texto
fica dentro da tela e evita marca/nav no site. Corais mantêm cores locais.
Reativar o checkbox dos marcos reinicia o tour. Proteínas preservam os pares
de tags do seu próprio helper. Visualizadores históricos não mudam.

Verificação: oito estudos em 33 fases (raízes, esqueleto, distorção, loop e
framing); corais atuais em 97 fases. Chromium e Zen 1.24.3b passaram os oito
estudos e mobile. Chromium passou as sequências dos 12 animais/corais nos
dois renderers, incluindo fade/hover/pike mobile; Zen passou os 17 modelos
nos dois. Previews em euphyllia-studies/ e animal-tags-r27/; site em r22/.
O teste local das tags é tests/check_animal_tags.cjs. Docs do site explicam
a instalação local. Assets, cores e fontes do site preservados.


## Full dome escolhido — revisão 28 / site 23

O usuário escolheu a variação 05, com tentáculos maiores, mais corrente,
pontas turquesa e o mesmo ângulo da miniatura. Ela passa a ser a Euphyllia
principal, asset r6: 137.218 pontos, 271.548 triângulos, quatro bifurcações
principais, vinte cabeças adultas e um broto lateral, 654 tentáculos.

Os ramos adultos do Full dome são preservados, exceto pela translação global
de enquadramento. Tentáculos adultos: comprimento médio na superfície +27,19%,
32 estações em vez de 24; nominal 3,65 em vez de 2,80. flexScale 1,27 e
flutterScale 1,24 mantêm fases independentes e ampliam o deslocamento máximo
em 42,78% sobre a variação 05 original. Pontas RGB .18/.92/.87 (turquesa),
com haste violeta/ouro. Sem aumentar sprites nem preencher o espaço entre pontos.

O broto antes partia da bifurcação oposta e atravessava a base. Agora sai da
bifurcação 2, pelo lado externo frontal/esquerdo; cabeça e tentáculos menores
foram mantidos. A verificação por cápsulas conservadoras dos anéis ósseos
encontra folga de 0,237 unidades para tecidos do broto nas 49 fases amostradas
e 0,526 para a haste depois da junção. Raízes e esqueleto ficam fixos no rig.

Câmera inicial permanece yaw −0,34 / pitch 0,38, exatamente a usada na foto
previews/euphyllia-studies/05.png; viewReference registra isso no asset.
Os oito estudos e suas miniaturas originais permanecem iguais como referências.
Builder: tools/build_corals.py euphyllia-glabrescens chama
build_selected_full_dome() em tools/build_euphyllia_studies.py. A função
build_torch_legacy preserva a construção r5 apenas como histórico.

Tags sequenciais, onda, pigmentação local, tema e os outros dezesseis modelos
continuam iguais. Site recebeu o mesmo asset e coral-motion.js com os
parâmetros opcionais dos estudos; os defaults do coral vermelho não mudam.
Imagem do Blog atualizada para a nova geometria e câmera. Capas/vídeo LinkedIn
arquivados não foram reexportados. Relatórios e capturas em
previews/euphyllia-full-dome/ e site previews/r23/. Ver docs/euphyllia-full-dome.txt.


## Full dome com grupos irregulares — revisão 29 / site 24

O usuário rejeitou o ramo menor muito comprido da r6. A r7 o conecta à
superfície do corallite_10 periférico, com haste de 0,8433 unidades em vez de
3,0388 (−72,25%). O broto fica a 1,0342 unidades da cabeça adulta mais próxima.
A raiz começa ligeiramente dentro do suporte vizinho para formar uma junção
contínua; não afastar novamente o broto para resolver interseções.

Vinte cabeças adultas + um broto, quatro grupos de cinco com offsets próprios,
alturas e densidades diferentes. A separação vertical adulta abrange 2,76
unidades. polypExpansion por cabeça entre 0,88 e 1,12 afeta comprimento,
abertura lateral e discretamente espessura/profundidade dos tecidos.
Não pulsar ou inflar o esqueleto: trata-se de diferença entre cabeças, enquanto
os tentáculos mantêm o rig de corrente aprovado. Pontas RGB .34/.97/.94,
turquesa mais claro. Câmera −.34/.38 e parâmetros de corrente mantidos.

Asset r7: 135.562 pontos / 268.236 triângulos, 654 tentáculos. Builds em
tools/build_euphyllia_studies.py, chamados por tools/build_corals.py. Os oito
estudos de referência não mudam. O usuário autorizou esta nova distribuição;
a preservação da posição dos ramos adultos da revisão anterior deixa de valer.

Verificação: 49 fases para broto e junção, com folga conservadora mínima
.0767 nos tecidos e .0783 na haste livre; 97 fases para deformação e ligações.
Chromium nos dois renderers; Zen no site e no inspetor; catálogo de 17.
Relatórios em previews/euphyllia-clusters-r7/ e site previews/r24/. Blog
usa a nova geometria. Fonte, tamanhos dos pontos, tags e demais modelos
permanecem iguais. Site: stage revision24, base e547987 e backup before-r24.


## Euphyllia aprovada e quatro tags precisas — revisão 30 / site 25

O usuário aprovou a geometria r7 da revisão 29. Preservar esta forma, cores,
câmera e corrente. A atualização altera somente os quatro marcos (landmarkRevision 1):
Flowing tentacles, Stony skeleton, Turquoise tips e Polyp mouth, nessa ordem.
A boca aponta para mouth_20 no broto lateral visível, em vez do disco oral.
O esqueleto aponta para sua superfície frontal; haste, texto e ponto herdam
as cores locais e acompanham o vértice deformado. A sequência existente
continua depois da onda, uma tag por vez, escrevendo e apagando suavemente.

Builder: annotate_selected_full_dome() em tools/build_euphyllia_studies.py.
Todos os sete arrays e os metadados das partes permanecem iguais à r7 aprovada.
Cache do asset 7-tags1. Teste tests/check_euphyllia_tags.cjs; relatórios e
capturas em previews/euphyllia-tags/. Detalhes em docs/euphyllia-anatomy.txt.
O site usa o mesmo JS e mantém a pool, os outros modelos e a imagem do Blog.

Apenas os marcadores da Euphyllia recebem um piso suave de luminosidade
para a boca violeta continuar legível. Pigmentação e brilho do modelo não mudam.

Verificação: Chromium nos dois renderers (desktop/mobile, quatro marcos,
entrada/cor/apagamento, quatro fases da corrente e replay). Zen 1.24.3b
passou os 17 modelos, navegação, partículas, hover/apagamento e mobile.


## Site com Studio privado — revisão 31 / site 26

O pedido atual altera o site pessoal, sem modificar qualquer geometria do
Dotmodels. tools/serve_zerotier.py agora importa /home/veritas/in-veritas/server.py
para a porta 8081: sessão de proprietário, /gablogin, editor de blogs, mídia e
Inbox. A porta 8080 preserva o inspetor estático existente. Um único banco é
compartilhado pelos dois IPs do ZeroTier. Dados privados ficam fora das raízes
servidas, em ~/.local/share/in-veritas; nunca copiar fixtures de teste para lá.

No site, tubarão-baleia centralizado horizontalmente mantendo o ângulo; nav Home · Projects · About · Blog · Work with me · Contact substitui
Etc. As escolhas técnicas ficam após login. Detalhes e testes estão em
/home/veritas/in-veritas/docs/site-r26.txt. A forma r7 da Euphyllia e suas quatro
tags aprovadas permanecem preservadas, assim como os outros modelos.

27/11: páginas Work with me e Contact escritas; formulário ligado à Inbox
privada. Ampliação dos peixes/corais somente por homeScale no site, sem tocar
nos assets do Dotmodels nem no diâmetro dos sprites. Testes gráficos foram
pausados para liberar a GPU e retomados com autorização explícita do usuário.
O stage agora é durável em .site-work/in-veritas-r26 (ignorado pelo Git).
O serviço agora é persistente na sessão do usuário para sobreviver a reinícios.

28/11: validação concluída no Chromium/Zen e por HTTP. Os corais ampliados
mantêm pelo menos 33 px de folga nas fases testadas em desktop/mobile;
imperadores passam atrás do nav. Geometria dos 17 modelos intacta.

Instalado e verificado em ambos os IPs ZeroTier: 10.147.19.205 e
172.22.140.16, portas 8080 (inspetor) / 8081 (site). Serviço de usuário
dotmodels-zerotier.service ativo/habilitado. Primeiro acesso em /gablogin usa
~/.local/share/in-veritas/first-login.txt (0600); nenhuma conta de teste foi
copiada. Backend mantém SQLite/mídias fora do diretório público.

## Projetos paralelos — continuidade de 28/11/2026

Site pessoal atualizado para revisão 27 em `/home/veritas/in-veritas`
(commit `1f14b38`). Globo no canto superior direito alterna francês, português
e inglês; preferência manual salva, detecção do navegador e fallback inglês.
O About contém a biografia fornecida pelo usuário, revisada em três idiomas,
placeholder de foto no canto superior esquerdo e links reais de LinkedIn,
GitHub e Discord. Quatro recomendações completas (Niji Martinet, Yann-Matt
Albert, Maria Paula Cunha e Nikki Abril) ficam em dados separados, com trechos
em cartões de pontos e diálogos de leitura integral. Preparado para acrescentar
novas recomendações/cartas. Textos dos depoimentos permanecem no inglês original.
Catálogo, geometrias, natação e mar intactos; trocar idioma não reinicia a cena.
Testes Chromium/Zen, mobile e instalação nos dois IPs passaram. Consultar
`/home/veritas/in-veritas/Agents.MD` e `docs/site-r27.txt` antes de alterar o site.

Novo projeto independente: `/home/veritas/protein-dotmodels` (commit inicial
`415c23d`). O usuário pediu um visualizador genérico de estruturas PDB/mmCIF
no navegador, com dotmodels, seleção de cadeias/resíduos/interações, filtros
de água/ligantes/íons, cores e exportação PNG. Três agentes implementaram dados,
renderização e interface. Exemplos locais: 1MSO, 1A6M e 4HHB; parsing e geometria
em workers, WebGL2 sem build/CDN. Arquivos locais não são enviados ao servidor.
Interações depositadas e candidatos por distância são distintos; não alegar
dinâmica molecular, montagem biológica automática ou superfície certificada.
Verificado em Chromium/Zen, com casos de NMR, cancelamento e coordenadas reais.

Hospedado por `protein-dotmodels.service`, porta 8082, localhost e os mesmos
IPs ZeroTier 10.147.19.205 / 172.22.140.16. O arquivo solicitado para a próxima
sessão é `/home/veritas/protein-dotmodels/agents.md`, também referenciado por
AGENTS.md. O projeto tem Git próprio e não depende desta pasta. Trabalhar na
pasta final, não no antigo stage ignorado `.site-work/protein-dotmodels`.


## Site, proteínas e GitHub — continuidade de 28/11/2026

- Repositório público desta coleção: `https://github.com/In-Veritas/dotmodels`.
  Não confundir com `In-Veritas/protein-dotmodels`, também público, ou com
  `In-Veritas/in-veritas-site`, privado por pedido explícito do usuário.
- Site atualizado para revisão 28: retrato com fundo sutil de pontos, sete
  trechos literais de cinco cartas e duas declarações, preservando as quatro
  recomendações do LinkedIn. Projects contém Skadi Console e os dois Dotmodels,
  com links próprios para GitHub. O visualizador genérico funciona em `/proteins/`.
- O código das proteínas continua independente em `/home/veritas/protein-dotmodels`.
  A cópia no site é atualizada pelo script `tools/sync-protein-viewer.py` do site,
  com hashes em `docs/protein-viewer-manifest.json`; sem dependência de runtime
  do outro diretório. Uploads de estruturas são lidos apenas no navegador.
- Novidades do visualizador: candidatos geométricos a π-stacking (química
  aromática do mmCIF + planos/ângulos/distâncias), método experimental, resolução,
  R-values disponíveis, seleção de conformeros, B-factor médio por resíduo em
  estruturas de difração, traço cinza do backbone e isolamento do entorno do ligante.
  B-factor não é RMSF; proximidade não prova função catalítica. Ainda não existem
  importação/alinhamento de trajetórias MD ou persistência temporal de contatos.
- Vídeos anteriores do visualizador: `exports/linkedin-viewer/` e
  `exports/linkedin-viewer-v02/`. O usuário achou a v02 verbosa e pediu uma versão
  sem painéis: **v03**, quadrada, só proteína e chamadas curtas em typewriter.
  Scripts atuais: `tools/export-protein-viewer-v03.cjs` e
  `tools/protein-viewer-film-v03.js`; saída em `exports/linkedin-viewer-v03/`.
  Renderização real WebGL, câmera/relógio controlados só na gravação. Nenhuma
  mudança de coordenadas. 1EVE mostra donepezil/TRP84/TRP279, água, filtros e
  B-factors; 1D3Z mostra os modelos RMN 1, 5 e 10, sem alegar trajetória MD.
- MP4s desta série são entregas locais ignoradas pelo Git; scripts, poster e
  provas/relatórios pequenos podem ser versionados. O MP4 anterior da insulina
  em `exports/linkedin-protein/` permanece preservado. Não publicar os PDFs
  privados de `promeusite.zip`; as cópias de trabalho ficam em `.site-work/`.
- Site e visualizador testados em Chromium/Zen, inclusive celulares. Site ativo
  nos IPs ZeroTier 10.147.19.205 e 172.22.140.16, porta 8081; `/proteins/` usa
  o mesmo serviço. Não há listener 127.0.0.1:8081 no serviço ZeroTier atual.
  O visualizador independente permanece também na porta 8082. Não houve compra,
  DNS ou publicação do site em um domínio público.
