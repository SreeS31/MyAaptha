package com.myaaptha.domain.finance;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.*;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** Deterministic scenario calculator. Never writes transactions or relationship records. */
public final class HouseholdProjection {
 private HouseholdProjection() {}
 public record Item(@NotBlank @Size(max=100) String name,
  @NotBlank @Pattern(regexp="INCOME|EXPENSE") String direction,
  @NotBlank @Size(max=60) String category,
  @NotNull @DecimalMin("0.01") @DecimalMax("1000000000000") BigDecimal amount,
  @NotBlank @Pattern(regexp="MONTHLY|QUARTERLY|YEARLY|ONCE") String frequency,
  @NotNull LocalDate startDate,LocalDate endDate,
  @DecimalMin("-100") @DecimalMax("100") BigDecimal annualGrowthPct) {}
 public record Dependant(@NotBlank @Size(max=100) String name,Long relationshipId,LocalDate birthDate,
  @Min(1) @Max(150) int supportUntilAge,@Min(1) @Max(100) int collegeStartAge,
  @NotNull @DecimalMin("0") @DecimalMax("1000000000000") BigDecimal schoolMonthly,
  @NotNull @DecimalMin("0") @DecimalMax("1000000000000") BigDecimal collegeMonthly,
  @NotNull @DecimalMin("0") @DecimalMax("1000000000000") BigDecimal medicalMonthly,
  @NotNull @DecimalMin("-100") @DecimalMax("100") BigDecimal medicalAnnualGrowthPct,
  @Min(0) @Max(150) int medicalStepAge,
  @NotNull @DecimalMin("1") @DecimalMax("10") BigDecimal medicalStepMultiplier) {}
 public record Scenario(@NotBlank @Size(max=50) String name,
  @NotNull @DecimalMin("-20") @DecimalMax("20") BigDecimal incomeDeltaPct,
  @NotNull @DecimalMin("-20") @DecimalMax("20") BigDecimal expenseDeltaPct,
  @NotNull @DecimalMin("-20") @DecimalMax("20") BigDecimal returnDeltaPct) {}
 public record Goal(@NotBlank @Size(max=100) String name,
  @NotNull @DecimalMin("0.01") @DecimalMax("1000000000000000") BigDecimal amount,
  @Min(1) @Max(30) int years) {}
 public record Plan(@NotBlank @Size(max=120) String name,
  @NotBlank @Pattern(regexp="[A-Z]{3}") String currency,@NotNull LocalDate startDate,
  @NotNull @DecimalMin("-1000000000000000") @DecimalMax("1000000000000000") BigDecimal openingBalance,
  @NotNull @DecimalMin("-50") @DecimalMax("100") BigDecimal inflationPct,
  @NotNull @DecimalMin("-100") @DecimalMax("100") BigDecimal annualReturnPct,
  @NotNull @Size(max=2000) List<@NotNull @Valid Item> items,
  @NotNull @Size(max=1000) List<@NotNull @Valid Dependant> dependants,
  @NotNull @Size(max=10) List<@NotNull @Valid Scenario> scenarios,
  @NotNull @Size(max=100) List<@NotNull @Valid Goal> goals) {}
 public record Point(String period,BigDecimal income,BigDecimal spending,BigDecimal net,
  BigDecimal balance,BigDecimal realBalance) {}
 public record Horizon(int years,BigDecimal income,BigDecimal spending,BigDecimal balance,BigDecimal realBalance) {}
 public record Comparison(String name,BigDecimal balance,BigDecimal realBalance) {}
 public record GoalResult(String name,int years,BigDecimal target,BigDecimal balance,BigDecimal shortfall) {}
 public record BudgetOption(String name,String action,Map<String,BigDecimal> firstYearSavings,
  BigDecimal firstYearNet,String firstCashShortfall,List<Point> years) {}
 public record Result(List<Point> months,List<Point> quarters,List<Point> years,List<Horizon> horizons,
  List<Comparison> scenarios,List<GoalResult> goals,Map<String,BigDecimal> incomeCategories,
  Map<String,BigDecimal> expenseCategories,BigDecimal firstYearIncome,BigDecimal firstYearSpending,
  List<String> insights,String notice,List<BudgetOption> budgetOptions) {}
 private static final BigDecimal ZERO=BigDecimal.ZERO.setScale(2);
 private static BigDecimal money(double n){if(!Double.isFinite(n))throw new IllegalArgumentException("Projection exceeds supported values");return BigDecimal.valueOf(n).setScale(2,RoundingMode.HALF_UP);}
 private static double rate(double r){return Math.max(-100,Math.min(100,r));}
 private static double growth(double r,long years){return Math.pow(1+rate(r)/100,years);}
 public static Result calculate(Plan plan,int horizon){
  if(!Set.of(5,10,15,20,25,30).contains(horizon))throw new IllegalArgumentException("Choose 5, 10, 15, 20, 25 or 30 years");
  Map<String,BigDecimal> income=new LinkedHashMap<>(),expenses=new LinkedHashMap<>();
  List<Point> base=series(plan,horizon,0,0,0,income,expenses);
  List<Horizon> horizons=new ArrayList<>();
  for(int y:new int[]{5,10,15,20,25,30})if(y<=horizon){var point=base.get(y*12-1);horizons.add(new Horizon(y,total(base.subList(0,y*12),true),total(base.subList(0,y*12),false),point.balance(),point.realBalance()));}
  List<Comparison> comparisons=new ArrayList<>();
  comparisons.add(new Comparison("Base",base.get(base.size()-1).balance(),base.get(base.size()-1).realBalance()));
  for(var scenario:plan.scenarios()){
   var points=series(plan,horizon,scenario.incomeDeltaPct().doubleValue(),scenario.expenseDeltaPct().doubleValue(),scenario.returnDeltaPct().doubleValue(),null,null);
   var last=points.get(points.size()-1);comparisons.add(new Comparison(scenario.name(),last.balance(),last.realBalance()));
  }
  List<GoalResult> goals=new ArrayList<>();
  for(var goal:plan.goals())if(goal.years()<=horizon){var balance=base.get(goal.years()*12-1).balance();goals.add(new GoalResult(goal.name(),goal.years(),goal.amount(),balance,goal.amount().subtract(balance).max(ZERO)));}
  List<String> insights=new ArrayList<>();
  base.stream().filter(p->p.balance().signum()<0).findFirst().ifPresent(p->insights.add("Projected cash shortfall starts in "+p.period()+". Review planned income, costs and timing."));
  BigDecimal firstIncome=total(base.subList(0,12),true),firstSpending=total(base.subList(0,12),false);
  insights.add("First 12 months: planned income "+firstIncome+", spending "+firstSpending+", cash surplus "+firstIncome.subtract(firstSpending)+" "+plan.currency()+".");
  expenses.entrySet().stream().max(Map.Entry.comparingByValue()).ifPresent(e->insights.add(e.getKey()+" is the largest planned cost category in the first 12 months."));
  if(plan.items().stream().noneMatch(i->i.direction().equals("INCOME")))insights.add("Add income sources to compare household income with expenses.");
  if(plan.dependants().stream().anyMatch(d->d.birthDate()==null))insights.add("Dependants without a birth date are excluded from age-based calculations. Add their date or use a manual expense.");
  for(var d:plan.dependants())if(d.birthDate()!=null&&ChronoUnit.MONTHS.between(YearMonth.from(d.birthDate()),YearMonth.from(plan.startDate()))>=d.supportUntilAge()*12L&&(d.schoolMonthly().signum()>0||d.collegeMonthly().signum()>0||d.medicalMonthly().signum()>0))insights.add(d.name()+": the selected support age has already been reached. These dependant budgets are excluded; review the support age.");
  return new Result(base,aggregate(base,true),aggregate(base,false),horizons,comparisons,goals,income,expenses,firstIncome,firstSpending,insights,
   "Scenarios use your editable assumptions, not guaranteed returns or financial advice. Amounts are "+plan.currency()+"; no currency conversion. Recurring payments fall in their start month and each scheduled interval. Annual increases apply at anniversaries. Dependants use monthly budgets; education changes at college age and support ends at the chosen age. Returns apply monthly to positive opening cash only; negative cash does not accrue loan interest. Inflation-adjusted cash uses plan-start purchasing power. Savings goals are independent comparisons against the same cash balance; targets are not reserved or deducted. Actual transactions are never created or included automatically.",budgetOptions(plan,horizon,base,expenses));
 }
 private static final Set<String> REVIEWABLE = Set.of("FOOD","CLOTHING","TRAVEL");
 private static List<BudgetOption> budgetOptions(Plan plan,int horizon,List<Point> baseline,Map<String,BigDecimal> baselineExpenses){
  var options=new ArrayList<BudgetOption>();
  options.add(option("Current budget","Use this as your comparison. Check that income, irregular bills and future costs are included.",baseline,Map.of()));
  boolean flexible=plan.items().stream().anyMatch(HouseholdProjection::reviewable);
  if(flexible){
   options.add(reducedBudget(plan,horizon,baselineExpenses,5,"Small spending cuts"));
   options.add(reducedBudget(plan,horizon,baselineExpenses,15,"Larger spending cuts"));
  }
  var stressed=series(plan,horizon,-2,2,0,null,null);
  options.add(option("Slower income, higher costs","Test income growing 2 percentage points slower and expenses growing 2 points faster each year. Keep a cash buffer for months with irregular bills.",stressed,Map.of()));
  if(!flexible){
   var zeroReturn=new Plan(plan.name(),plan.currency(),plan.startDate(),plan.openingBalance(),plan.inflationPct(),ZERO,plan.items(),plan.dependants(),plan.scenarios(),plan.goals());
   options.add(option("Budget without cash returns","Check whether income alone can cover spending. Review expense entries for costs you can reduce before setting savings targets.",series(zeroReturn,horizon,0,0,0,null,null),Map.of()));
  }
  return options;
 }
 private static boolean reviewable(Item item){
  return "EXPENSE".equals(item.direction())&&REVIEWABLE.contains(item.category().trim().toUpperCase(Locale.ROOT));
 }
 private static Plan reducedPlan(Plan plan,int percent){
  BigDecimal multiplier=BigDecimal.valueOf(100-percent,2);
  var items=plan.items().stream().map(item->reviewable(item)
   ?new Item(item.name(),item.direction(),item.category(),item.amount().multiply(multiplier),item.frequency(),item.startDate(),item.endDate(),item.annualGrowthPct())
   :item).toList();
  return new Plan(plan.name(),plan.currency(),plan.startDate(),plan.openingBalance(),plan.inflationPct(),plan.annualReturnPct(),items,plan.dependants(),plan.scenarios(),plan.goals());
 }
 private static BudgetOption reducedBudget(Plan plan,int horizon,Map<String,BigDecimal> baselineExpenses,int percent,String name){
  var edited=reducedPlan(plan,percent);
  Map<String,BigDecimal> expenses=new LinkedHashMap<>(), savings=new LinkedHashMap<>();
  var points=series(edited,horizon,0,0,0,null,expenses);
  baselineExpenses.forEach((category,amount)->{
   BigDecimal difference=amount.subtract(expenses.getOrDefault(category,ZERO));
   if(difference.signum()>0)savings.put(category,difference);
  });
  return option(name,"Try reducing flexible food, clothing and travel costs by "+percent+"%. Review which entries you can realistically reduce. Keep room for essential costs.",points,savings);
 }
 private static BudgetOption option(String name,String action,List<Point> points,Map<String,BigDecimal> savings){
  var firstYear=points.subList(0,12);
  String shortfall=points.stream().filter(point->point.balance().signum()<0).map(Point::period).findFirst().orElse(null);
  return new BudgetOption(name,action,savings,total(firstYear,true).subtract(total(firstYear,false)),shortfall,annual(points));
 }
 private static List<Point> annual(List<Point> points){
  var years=new ArrayList<Point>();
  for(int start=0;start<points.size();start+=12){
   var window=points.subList(start,start+12);
   var end=window.getLast();
   var income=total(window,true);
   var spending=total(window,false);
   years.add(new Point(window.getFirst().period()+" to "+end.period(),income,spending,income.subtract(spending),end.balance(),end.realBalance()));
  }
  return years;
 }
 public record Line(String name,String direction,String category,int payments,String first,String last,BigDecimal total){}
 private static void add(Map<Integer,Line> lines,int key,String name,String direction,String category,YearMonth month,BigDecimal amount){
  if(amount.signum()==0)return;
  var old=lines.get(key);
  lines.put(key,new Line(name,direction,category,old==null?1:old.payments()+1,old==null?month.toString():old.first(),month.toString(),old==null?amount:old.total().add(amount)));
 }
 public static List<Line> details(Plan plan,int year,String option){
  if(year<1||year>30)throw new IllegalArgumentException("Invalid plan year");
  var selected=switch(option){
   case "Small spending cuts" -> reducedPlan(plan,5);
   case "Larger spending cuts" -> reducedPlan(plan,15);
   case "Current budget","Budget without cash returns","Slower income, higher costs" -> plan;
   default -> throw new IllegalArgumentException("Invalid budget option");
  };
  boolean stress=option.equals("Slower income, higher costs");
  var lines=new LinkedHashMap<Integer,Line>();
  series(selected,year,stress?-2:0,stress?2:0,0,null,null,lines);
  return lines.values().stream().sorted(Comparator.comparing(Line::total).reversed()).toList();
 }
 private static List<Point> series(Plan p,int horizon,double incomeDelta,double expenseDelta,double returnDelta,Map<String,BigDecimal> incomeCats,Map<String,BigDecimal> expenseCats){
  return series(p,horizon,incomeDelta,expenseDelta,returnDelta,incomeCats,expenseCats,null);
 }
 private static List<Point> series(Plan p,int horizon,double incomeDelta,double expenseDelta,double returnDelta,Map<String,BigDecimal> incomeCats,Map<String,BigDecimal> expenseCats,Map<Integer,Line> lines){
  List<Point> result=new ArrayList<>();BigDecimal balance=p.openingBalance().setScale(2,RoundingMode.HALF_UP);YearMonth start=YearMonth.from(p.startDate());
  double monthlyReturn=Math.pow(1+rate(p.annualReturnPct().doubleValue()+returnDelta)/100,1.0/12)-1;
  for(int index=lines==null?0:(horizon-1)*12;index<horizon*12;index++){
   int key=0;
   YearMonth month=start.plusMonths(index);BigDecimal income=ZERO,spending=ZERO;
   for(var item:p.items()){
    key++;
    long elapsed=ChronoUnit.MONTHS.between(YearMonth.from(item.startDate()),month);
    if(elapsed<0||(item.endDate()!=null&&month.isAfter(YearMonth.from(item.endDate()))))continue;
    boolean due=switch(item.frequency()){case "MONTHLY"->true;case "QUARTERLY"->elapsed%3==0;case "YEARLY"->elapsed%12==0;case "ONCE"->elapsed==0;default->false;};
    if(!due)continue;
    double delta=item.direction().equals("INCOME")?incomeDelta:expenseDelta;
    double annual=item.annualGrowthPct()==null?(item.direction().equals("EXPENSE")?p.inflationPct().doubleValue():0):item.annualGrowthPct().doubleValue();
    BigDecimal amount=money(item.amount().doubleValue()*growth(annual+delta,elapsed/12));
    if(lines!=null)add(lines,key,item.name(),item.direction(),item.category(),month,amount);
    if(item.direction().equals("INCOME")){income=income.add(amount);if(index<12&&incomeCats!=null)incomeCats.merge(item.category(),amount,BigDecimal::add);}
    else{spending=spending.add(amount);if(index<12&&expenseCats!=null)expenseCats.merge(item.category(),amount,BigDecimal::add);}
   }
   for(var dependant:p.dependants()){
    key+=3;
    if(dependant.birthDate()==null||month.isBefore(YearMonth.from(dependant.birthDate())))continue;
    // Birthday transitions occur in the birthday month, consistently for leap dates.
    int age=(int)ChronoUnit.MONTHS.between(YearMonth.from(dependant.birthDate()),month)/12;
    if(age>=dependant.supportUntilAge())continue;
    double education=(age<dependant.collegeStartAge()?dependant.schoolMonthly():dependant.collegeMonthly()).doubleValue()*growth(p.inflationPct().doubleValue()+expenseDelta,index/12);
    double medical=dependant.medicalMonthly().doubleValue()*growth(dependant.medicalAnnualGrowthPct().doubleValue()+expenseDelta,index/12)*(age>=dependant.medicalStepAge()?dependant.medicalStepMultiplier().doubleValue():1);
    BigDecimal edu=money(education),health=money(medical);spending=spending.add(edu).add(health);
    if(lines!=null){
     boolean school=age<dependant.collegeStartAge();
     add(lines,school?key-2:key-1,dependant.name(),"EXPENSE",school?"School":"College",month,edu);
     add(lines,key,dependant.name(),"EXPENSE","Health",month,health);
    }
    if(index<12&&expenseCats!=null){expenseCats.merge("EDUCATION",edu,BigDecimal::add);expenseCats.merge("HEALTH",health,BigDecimal::add);}
   }
   if(lines!=null)continue;
   BigDecimal net=income.subtract(spending),returns=balance.signum()>0?money(balance.doubleValue()*monthlyReturn):ZERO;
   balance=balance.add(returns).add(net);
   result.add(new Point(month.toString(),income,spending,net,balance,money(balance.doubleValue()/Math.pow(1+p.inflationPct().doubleValue()/100,(index+1)/12.0))));
  }
  return result;
 }
 private static BigDecimal total(List<Point> rows,boolean income){return rows.stream().map(p->income?p.income():p.spending()).reduce(ZERO,BigDecimal::add);}
 private static List<Point> aggregate(List<Point> points,boolean quarter){
  if(!quarter)return annual(points);
  Map<String,List<Point>> groups=new LinkedHashMap<>();
  for(var p:points){YearMonth m=YearMonth.parse(p.period());String key=quarter?m.getYear()+" Q"+((m.getMonthValue()-1)/3+1):""+m.getYear();groups.computeIfAbsent(key,k->new ArrayList<>()).add(p);}
  return groups.entrySet().stream().map(e->{var last=e.getValue().get(e.getValue().size()-1);BigDecimal income=total(e.getValue(),true),spending=total(e.getValue(),false);return new Point(e.getKey(),income,spending,income.subtract(spending),last.balance(),last.realBalance());}).toList();
 }
}
