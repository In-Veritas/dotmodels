INSULINA — MATERIAL PARA LINKEDIN

Arquivos finais:
  insulin-dotmodels-linkedin.mp4 — H.264, yuv420p, 1080 × 1080, 60 fps, 20 s.
  insulin-preview.gif — prévia em loop, 720 × 720, 20 fps, 20 s.
  insulin-poster.png — quadro estático em 1080 × 1080.
  linkedin-post-pt.txt — rascunho do post, em português.
  index.html?species=insulin — composição offline animada, sem controles.

Nada foi publicado ou enviado. O vídeo não contém trilha de áudio.
Os 20 segundos mostram uma volta completa do rig de 28 segundos, a 1.4×.
A página interativa reproduz a mesma composição e sequência de 20 segundos.

COMPOSIÇÃO E CORES

Exceção solicitada exclusivamente para este material do LinkedIn.
O visualizador normal e o modelo aprovado permanecem monocromáticos.
As cores são aplicadas a um buffer temporário da composição; não alteram
os arrays do modelo. Cadeia A: ciano vivo; B: rosa; S–S: amarelo; água: verde-lima;
zinco e contatos selecionados: violeta. As cadeias laterais
têm a cor da respectiva cadeia, com menor intensidade. Legenda de 5 grupos.

0–2 s: pontos brancos. 2–5.8 s: linha vertical atravessa a estrutura e deixa
as cores à esquerda. 6–10.5 s: rótulos das cadeias A/B; 10.65–15 s: ponte
Cys A7–Cys B7 e Zn D501; 15.15–19.9 s: água B511 e contato His B10.
Texto digitado em passos de 55 ms e apagado letra por letra, com hastes que
seguem vértices deformados da categoria correta na mesma câmera do renderer.
Dois rótulos por vez, fundos transparentes. Não são pontos decorativos soltos.

A mesma malha de 18.337 vértices / 35.248 triângulos fornece pontos,
ocultação e normais. Não foram acrescentadas partículas decorativas.
O título, a legenda e a observação científica são desenhados em um canvas
de composição, e já fazem parte dos arquivos exportados.

SIGNIFICADO CIENTÍFICO

Estrutura de partida: PDB 1MSO, insulina humana determinada por difração
de raios X a 1,0 Å. O estudo mostra uma molécula A+B selecionada do cristal,
com 21 + 30 resíduos, 3 pontes dissulfeto, 29 oxigênios de águas próximas,
um Zn depositado e dois contatos selecionados com operadores identidade.
A coordenação hexamérica completa do Zn NÃO está representada. Nenhum
ligante orgânico ou átomo de hidrogênio foi inventado. Os pequenos objetos
de água representam somente os oxigênios depositados.

A rotação e as flutuações são uma ilustração gráfica determinística.
Não são uma trajetória calculada de dinâmica molecular, não representam
tempo físico, temperatura, forças ou uma previsão funcional. A utilização
futura para visualizar trajetórias moleculares é um objetivo do projeto.
Não há benchmark comparativo de desempenho neste material.

FONTES

RCSB PDB 1MSO:
https://www.rcsb.org/structure/1MSO
Identificador persistente:
https://doi.org/10.2210/pdb1MSO/pdb
Smith, G. D.; Pangborn, W. A.; Blessing, R. H. (2003).
The structure of T6 human insulin at 1.0 Å resolution.
Acta Crystallographica D 59:474–482.
https://doi.org/10.1107/S0907444902023685

Seleção atomística auditável:
../../models/experiments/insulin/source/insulin-detail-selection.json
Detalhes das águas, zinco, fontes, escala e flutuações:
../../docs/insulin-detail.txt

REPRODUZIR

Na raiz /home/veritas/dotmodels, usando o Node disponível no ambiente:
  /home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node tools/export_linkedin_protein.cjs --preview
  /home/veritas/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node tools/export_linkedin_protein.cjs

O primeiro comando gera sete quadros de prova e o poster. O segundo
gera 1.200 quadros em uma pasta temporária e codifica MP4/GIF via FFmpeg.
Playwright/Chromium e FFmpeg devem estar instalados. Coordenar o browser
com qualquer teste gráfico simultâneo em software rendering.

source/ contém um snapshot do renderer e do rig, mais a composição. O
script de exportação aplica mudanças somente ao snapshot: paleta colorida,
câmera estável de molécula, zoom de 1.25×, ocultação do letreiro antigo e desenho por fase.
O enquadramento dos pontos brancos/coloridos, a direção da passagem de cor
e as âncoras reais dos rótulos são conferidos nas sete provas e em
amostras durante a volta; o modelo permanece dentro da área reservada.
Os assets moleculares originais são lidos, nunca regravados. Seus hashes
são conferidos antes/depois e registrados em verification.json. A partir
de uma nova versão do renderer, verificar as sete provas antes de gerar
o vídeo. video-metadata.json registra o codec e as dimensões finais.

VERIFICAÇÃO DA VERSÃO FINAL

MP4 decodificado: H.264/yuv420p, 1080×1080, 60/1 fps, 1.200 quadros e
20.000 s. Os primeiros 60 quadros decodificados têm hashes distintos: não
foi apenas repetida uma sequência a 30 fps. GIF: 400 quadros, 720×720,
20 fps, loop infinito. Quadro decodificado aos 8 s inspecionado.
Sete provas e 20 amostras temporais conferem enquadramento, início branco,
frente de cor, âncoras dentro da cena e máximo de dois rótulos por vez.
