"use strict";
// All positions use the final PNG's coordinates; resizing only scales its preview.
window.DOTMODELS_COMPOSITION = {
  width:1584, height:396,
  modelArea:{x:368,y:112,width:1158,height:262},
  camera:{yaw:-.34,pitch:.32},
  pointSize:3.2,
  lettering:{x:378,y:30,scientificSize:35,commonSize:13,maxWidth:500}
};
(() => {
  const stage = document.querySelector(".cover-stage"), viewport = document.getElementById("viewport");
  const save = document.getElementById("cover-save"), replay = document.getElementById("cover-replay");
  const feedback = document.querySelector(".cover-feedback");
  new ResizeObserver(([entry]) => viewport.style.setProperty("--cover-scale",entry.contentRect.width/1584)).observe(stage);
  document.getElementById("scene").addEventListener("dotmodels:ready",({ detail }) => {
    document.querySelectorAll("[data-cover-species]").forEach(button => button.setAttribute("aria-pressed",button.dataset.coverSpecies===detail.species));
    save.disabled = false; replay.disabled = false;
  });
  document.querySelectorAll("[data-cover-species]").forEach(button => button.addEventListener("click",() => {
    save.disabled = true; replay.disabled = true; feedback.textContent = "";
    window.dotmodels.select(button.dataset.coverSpecies);
  }));
  replay.addEventListener("click",() => { feedback.textContent=""; window.dotmodels.replay(); });
  save.addEventListener("click",async () => {
    save.disabled=true;
    try {
      window.dotmodels.finishReveal();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const blob = await new Promise(resolve => document.getElementById("scene").toBlob(resolve,"image/png"));
      if (!blob) throw new Error("Could not export the cover. Please try again.");
      const url=URL.createObjectURL(blob), link=document.createElement("a");
      link.href=url;link.download=`dotmodels-linkedin-${window.dotmodels.state.model.id}-1584x396.png`;link.click();
      setTimeout(() => URL.revokeObjectURL(url),10000);
      feedback.textContent="PNG ready · 1584 × 396";
    } catch (error) { feedback.textContent=error.message; }
    finally { save.disabled=false; }
  });
})();
