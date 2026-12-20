// Nom, code LOINC éventuel, unités admises, synonymes de lecture.
const source = `
#Hémogramme
Hématies|789-8|T/L|globules rouges,erythrocytes,rbc
Hémoglobine|718-7|g/dL g/L|hb,hgb,hemoglobin
Hématocrite|4544-3|%|hct,hematocrit
VGM|787-2|fL|volume globulaire moyen,mcv,v g m
TCMH|785-6|pg|teneur corpusculaire moyenne en hemoglobine,mch,t c m h
CCMH|786-4|g/dL g/L|mchc,c c m h
IDR|788-0|%|rdw,indice de distribution des globules rouges,i d r,idr cv,rdw cv
Leucocytes|6690-2|G/L /mm³|globules blancs,wbc
Plaquettes|777-3|G/L /mm³|thrombocytes,plt,platelets,platelet count
Volume plaquettaire moyen|32623-1|fL|vpm,mpv,v p m
Plaquettocrite|51637-7|%|plateletcrit
Réticulocytes|14196-0|G/L
Réticulocytes en %|17849-1|%|reticulocytes
Érythroblastes||G/L
#Formule leucocytaire
Neutrophiles|751-8|G/L /mm³|polynucleaires neutrophiles,pnn,neutrophils,neutrophils absolute
Neutrophiles en %|770-8|%|neutrophiles,polynucleaires neutrophiles,pnn,neutrophils
Éosinophiles|711-2|G/L /mm³|polynucleaires eosinophiles,pne,eosinophils,eos,eos absolute
Éosinophiles en %|713-8|%|eosinophiles,polynucleaires eosinophiles,pne,eosinophils,eos
Basophiles|704-7|G/L /mm³|polynucleaires basophiles,pnb,basophils,basos,baso absolute
Basophiles en %|706-2|%|basophiles,polynucleaires basophiles,pnb,basophils,basos
Lymphocytes|731-0|G/L /mm³|lymphs,lymphs absolute
Lymphocytes en %|736-9|%|lymphocytes,lymphs
Monocytes|742-7|G/L /mm³|monocytes absolute
Monocytes en %|5905-5|%|monocytes
Granulocytes immatures|53115-2|G/L /mm³|granulocytes immatures absolus
Granulocytes immatures en %|71695-1|%|granulocytes immatures
Lymphocytes CD4||/mm³
Lymphocytes CD8||/mm³
Rapport CD4/CD8||ratio
#Glycémie et diabète
Glycémie à jeun|1558-6|g/L mg/dL mg/L|glucose a jeun,glycemie a jeun plasma
Glycémie à jeun (molaire)|14771-0|mmol/L|glycemie a jeun,glucose a jeun
Glycémie|2345-7|g/L mg/dL mg/L|glucose,glucose sanguin
Glycémie (molaire)|14749-6|mmol/L|glycemie,glucose
HbA1c|4548-4|%|hemoglobine glyquee,hemoglobine glyquee hba1c,hemoglobin a1c
HbA1c IFCC|59261-8|mmol/mol|hba1c
Insuline|20448-7|µUI/mL mUI/L|insulinemie
Peptide C|1986-9|ng/mL|c peptide
Peptide C (molaire)|14633-2|nmol/L|peptide c,c peptide
Fructosamine||µmol/L
HOMA-IR||ratio
Glycémie à 30 min||g/L mmol/L
Glycémie à 60 min||g/L mmol/L
Glycémie à 90 min||g/L mmol/L
Glycémie à 120 min||g/L mmol/L
Insuline à 30 min||µUI/mL
Insuline à 60 min||µUI/mL
Insuline à 120 min||µUI/mL
#Bilan lipidique
Cholestérol total|2093-3|g/L mg/dL mg/L|cholesterol,total cholesterol
Cholestérol total (molaire)|14647-2|mmol/L|cholesterol total,cholesterol
Cholestérol HDL|2085-9|g/L mg/dL mg/L|hdl,hdl cholesterol,hdl c
Cholestérol HDL (molaire)|14646-4|mmol/L|hdl,hdl cholesterol,cholesterol hdl,hdl c
Cholestérol LDL|2089-1|g/L mg/dL mg/L|ldl,ldl cholesterol,ldl c
Cholestérol LDL (molaire)|22748-8|mmol/L|ldl,ldl cholesterol,cholesterol ldl,ldl c
Cholestérol LDL calculé|13457-7|g/L mg/dL|ldl calcule,ldl cholesterol calculated
Cholestérol non-HDL|43396-1|g/L mg/dL|non hdl,non hdl cholesterol
Cholestérol VLDL|2091-7|g/L mg/dL|vldl cholesterol
Triglycérides|2571-8|g/L mg/dL mg/L
Triglycérides (molaires)|14927-8|mmol/L|triglycerides
Rapport cholestérol total/HDL|9830-1|ratio
Rapport LDL/HDL||ratio
Apolipoprotéine A1|1869-7|g/L mg/dL|apo a1
Apolipoprotéine B|1884-6|g/L mg/dL|apo b
Lipoprotéine (a)|10835-7|g/L mg/dL mg/L|lp a
Lipoprotéine (a) molaire|43583-4|nmol/L|lp a
Oméga 3||%
Oméga 6||%
#Fonction rénale
Créatinine|2160-0|mg/L mg/dL|creatininemie,creatinine serum
Créatinine (molaire)|14682-9|µmol/L|creatinine,creatininemie,creatinine serum
DFG CKD-EPI|62238-1|mL/min/1,73m²|dfg estime par ckd epi,ckd epi,estimation du dfg selon la formule ckd epi
DFG MDRD|77147-7|mL/min/1,73m²|dfg selon mdrd,dfg estime par mdrd
Clairance de la créatinine||mL/min
Urée|3091-6|g/L mg/dL mg/L|uree sanguine
Urée (molaire)|22664-7|mmol/L|uree,uree sanguine
Acide urique|3084-1|mg/L mg/dL|uricemie
Acide urique (molaire)|14933-6|µmol/L|uricemie,acide urique
Cystatine C|33863-2|mg/L
#Foie et pancréas
ALAT|1742-6|U/L UI/L|alat sgpt,sgpt,gpt,transaminases alat,tgp,alat transaminases tgp
ASAT|1920-8|U/L UI/L|asat sgot,sgot,got,transaminases asat,tgo,asat transaminases tgo
Gamma-GT|2324-2|U/L UI/L|ggt,gamma glutamyl transferase,gamma gt
Phosphatases alcalines|6768-6|U/L UI/L|pal
Bilirubine totale|1975-2|mg/L mg/dL
Bilirubine totale (molaire)|14631-6|µmol/L|bilirubine totale
Bilirubine conjuguée|1968-7|mg/L mg/dL|bilirubine directe
Bilirubine conjuguée (molaire)|14629-0|µmol/L|bilirubine directe,bilirubine conjuguee
Bilirubine libre|1971-1|mg/L mg/dL|bilirubine indirecte
Bilirubine libre (molaire)|14630-8|µmol/L|bilirubine libre,bilirubine indirecte
Lipase|3040-3|U/L UI/L|lipasemie
Amylase|1798-8|U/L UI/L
LDH|2532-0|U/L UI/L|lactate deshydrogenase
Ammoniémie||µmol/L
Cholinestérase||U/L
#Ionogramme et minéraux
Sodium|2951-2|mmol/L|natremie,na,sodium plasmatique,sodium serique
Potassium|2823-3|mmol/L|kaliemie,k,potassium plasmatique,potassium serique
Chlorures|2075-0|mmol/L|chlore,chloremie,chlorure
Bicarbonates|1963-8|mmol/L|reserve alcaline
Calcium|17861-6|mg/L mg/dL|calcemie
Calcium (molaire)|2000-8|mmol/L|calcium,calcemie
Calcium corrigé||mmol/L mg/L
Calcium ionisé||mmol/L
Magnésium|19123-9|mg/L mg/dL|magnesemie
Magnésium (molaire)|2601-3|mmol/L|magnesium,magnesemie
Phosphore|2777-1|mg/L mg/dL|phosphates,phosphoremie
Phosphore (molaire)|14879-1|mmol/L|phosphore,phosphates
Zinc||µmol/L mg/L
Cuivre||µmol/L mg/L
Sélénium||µg/L
Osmolalité plasmatique||mOsm/kg
Trou anionique||mmol/L
#Gaz du sang
pH artériel|2744-1|pH
pCO2 artérielle|2019-8|mmHg kPa
pO2 artérielle|2703-7|mmHg kPa
Saturation artérielle en oxygène||%
Lactate||mmol/L
Excès de base||mmol/L
Carboxyhémoglobine||%
Méthémoglobine||%
#Bilan martial
Ferritine|2276-4|µg/L ng/mL|ferritinemie,ferritin
Fer sérique|2498-4|µg/dL mg/L µg/L|fer,sideremie
Fer sérique (molaire)|14798-3|µmol/L|fer,fer serique
Transferrine|3034-6|g/L mg/dL
Saturation de la transferrine|2502-3|%|cst,coefficient de saturation de la transferrine
Capacité totale de fixation du fer||µmol/L mg/L
Récepteur soluble de la transferrine||mg/L
Haptoglobine|4542-7|g/L mg/dL
#Vitamines
Vitamine D (25-OH)|62292-8|ng/mL µg/L|vitamine d,25 oh vitamine d,vitamine d totale,25 oh vitamin d total,vitamin d 25 hydroxy
Vitamine D (molaire)||nmol/L|vitamine d,25 oh vitamine d
Vitamine B12|2132-9|pg/mL ng/L|cobalamine
Vitamine B12 (molaire)|14685-2|pmol/L|vitamine b12
Folates|2284-8|ng/mL µg/L|vitamine b9,acide folique,folates seriques
Folates (molaires)||nmol/L|folates,vitamine b9
Vitamine A||mg/L µmol/L
Vitamine B1||nmol/L
Vitamine B6||nmol/L
Vitamine C||mg/L µmol/L
Vitamine E||mg/L µmol/L
Vitamine K1||ng/mL
#Thyroïde
TSH|3016-3|mUI/L µUI/mL|tsh ultrasensible,tsh us,thyreostimuline,thyroid stimulating hormone tsh
T3 libre|3051-0|pg/mL ng/L|ft3,t3l,free triiodothyronine ft3
T3 libre (molaire)|14928-6|pmol/L|t3 libre,ft3,t3l,free triiodothyronine ft3
T4 libre|3024-7|ng/dL ng/L pg/mL|ft4,t4l,free thyroxine ft4
T4 libre (molaire)|14920-3|pmol/L|t4 libre,ft4,t4l,free thyroxine ft4
T3 totale||nmol/L ng/mL
T4 totale||nmol/L µg/dL
Anti-TPO|8099-4|UI/mL|anticorps anti tpo,anticorps antithyroperoxydase
Anti-thyroglobuline|8098-6|UI/mL|anticorps anti thyroglobuline,anti tg
Thyroglobuline|3013-0|ng/mL
Anticorps anti-récepteur de la TSH||UI/L
Calcitonine|1992-7|pg/mL
#Hormones
Testostérone totale|2986-8|ng/mL ng/dL|testosterone
Testostérone totale (molaire)|14913-8|nmol/L|testosterone
Testostérone libre||pg/mL pmol/L
SHBG||nmol/L
Œstradiol|2243-4|pg/mL ng/L|estradiol
Œstradiol (molaire)||pmol/L|estradiol
Progestérone|2839-9|ng/mL
Prolactine|2842-3|ng/mL µg/L
FSH|15067-2|UI/L mUI/mL
LH|10501-5|UI/L mUI/mL
Cortisol|2143-6|µg/dL|cortisolemie
Cortisol (molaire)|14675-3|nmol/L|cortisol,cortisolemie
ACTH||pg/mL
DHEA-S||µmol/L µg/dL
AMH||ng/mL pmol/L
Bêta-HCG||UI/L mUI/mL
Aldostérone||pmol/L ng/L
Rénine||mUI/L ng/L
IGF-1||ng/mL
#Hémostase
INR|6301-6|ratio
Taux de prothrombine||%|tp
Temps de Quick||s
TCA||s|temps de cephaline activee
Ratio TCA||ratio
Fibrinogène|3255-7|g/L mg/dL
D-dimères||ng/mL µg/L mg/L
Antithrombine||%
Protéine C||%
Protéine S||%
Facteur VIII||%
Facteur IX||%
Facteur XI||%
Temps de thrombine||s
#Inflammation
CRP|1988-5|mg/L mg/dL|proteine c reactive,proteine c reactive crp
CRP ultrasensible|30522-7|mg/L|crp us,hs crp
Vitesse de sédimentation|4537-7|mm/h|vs,vs 1ere heure
Procalcitonine|33959-8|ng/mL µg/L
Orosomucoïde||g/L
Interleukine 6||pg/mL
#Cœur et muscle
Créatine kinase|2157-6|U/L UI/L|cpk,ck
CK-MB||ng/mL
Troponine T ultrasensible|67151-1|ng/L|troponine t hs
Troponine I ultrasensible|89579-7|ng/L|troponine i hs
NT-proBNP|33762-6|pg/mL ng/L
BNP|30934-4|pg/mL ng/L
Myoglobine||µg/L ng/mL
Homocystéine|13965-9|µmol/L
#Marqueurs tumoraux
PSA total|2857-1|ng/mL µg/L|psa
PSA libre|10886-0|ng/mL µg/L
Rapport PSA libre/total||%
ACE|2039-6|ng/mL µg/L
AFP|1834-1|ng/mL µg/L|alpha foetoproteine
CA 125|10334-1|U/mL
CA 15-3|6875-9|U/mL
CA 19-9|24108-3|U/mL
HE4||pmol/L
Cyfra 21-1||ng/mL
#Protéines et immunologie
Protéines totales|2885-2|g/L g/dL|protides totaux,proteinemie
Albumine|1751-7|g/L g/dL|albuminemie
Préalbumine||g/L mg/L
Alpha-1 globulines||g/L %
Alpha-2 globulines||g/L %
Bêta-1 globulines||g/L %
Bêta-2 globulines||g/L %
Gamma-globulines||g/L %
Rapport albumine/globulines||ratio
IgA|2458-8|g/L mg/dL
IgG|2465-3|g/L mg/dL
IgM|2472-9|g/L mg/dL
IgE totales||kUI/L UI/mL
Complément C3||g/L
Complément C4||g/L
Facteur rhumatoïde||UI/mL
#Urines
Créatinine urinaire|2161-8|mg/L mg/dL g/L
Créatinine urinaire (molaire)||mmol/L|creatinine urinaire
Albuminurie||mg/L mg/24h
Protéinurie||g/L mg/L g/24h
Rapport albumine/créatinine urinaire||mg/g mg/mmol
Rapport protéine/créatinine urinaire||mg/g mg/mmol
Glycosurie||g/L mmol/L
Leucocytes urinaires||/mL /µL
Hématies urinaires||/mL /µL
Densité urinaire||ratio
pH urinaire||pH
Nitrites urinaires||—
Corps cétoniques urinaires||—
Sodium urinaire||mmol/L
Potassium urinaire||mmol/L
Calcium urinaire||mmol/L mg/L
Urée urinaire||mmol/L g/L
Volume urinaire||mL/24h L/24h
#Sérologies et PCR
Antigène HBs|5195-3|—|ag hbs,hbsag,recherche antigene hbs,recherche de l antigene hbs
Anticorps anti-HBs|16935-9|UI/L mUI/mL|ac anti hbs,titre des anticorps anti hbs,titre anticorps anti hbs,anti hbs
Anticorps anti-HBs (qualitatif)|22322-2|—|anticorps anti hbs,ac anti hbs,anti hbs,recherche anticorps anti hbs,recherche des anticorps anti hbs
Anticorps anti-HBc totaux|16933-4|—|anticorps anti hbc,ac anti hbc totaux,ac anti hbc,recherche anticorps anti hbc totaux,recherche des anticorps anti hbc totaux,anti hbc total
Antigène HBe||—
Anticorps anti-HBe||—
Anticorps anti-VHC|16128-1|—|ac anti vhc,ac anti hcv,anticorps anti hcv,recherche anticorps anti hcv,recherche anticorps anti vhc,recherche des anticorps anti hcv
Anticorps anti-VHA||—
IgM anti-VHA|13950-1|—|igm anti hav,anticorps igm anti vha,recherche igm anti vha,recherche igm anti hav,recherche des igm anti vha
Sérologie VIH 1 et 2||—
VIH 1/2 + Ag p24|56888-1|—|recherche des ac anti hiv 1/2 + agp24,recherche des ac anti vih 1/2 + agp24,ac anti hiv 1/2 + agp24,ac anti vih 1/2 + agp24,anticorps anti vih 1/2 + agp24,anticorps anti hiv 1/2 + agp24
Anticorps antinucléaires||—
Anti-ADN natif||UI/mL
ADN VHB||UI/mL copies/mL —
ARN VHC||UI/mL —
ADN CMV||UI/mL copies/mL —
ADN BK virus||copies/mL —
IgG rubéole||UI/mL
IgG toxoplasmose||UI/mL
#Métaux et suivi de traitements
Plomb sanguin||µg/L
Mercure sanguin||µg/L
Cadmium sanguin||µg/L
Arsenic sanguin||µg/L
Tacrolimus||ng/mL
Ciclosporine||ng/mL
Acide mycophénolique||mg/L
Lithium||mmol/L
Digoxine||ng/mL
Acide valproïque||mg/L
`
export const catalog=[]
let group
for(const line of source.trim().split('\n')){
 if(line.startsWith('#')){group=line.slice(1);continue}
 const [name,code,u,a='']=line.split('|')
 catalog.push({group,name,code,units:u.split(' '),aliases:[name,...a.split(',').filter(Boolean)]})
}
