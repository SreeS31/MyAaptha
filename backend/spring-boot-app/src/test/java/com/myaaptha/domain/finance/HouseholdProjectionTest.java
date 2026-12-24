package com.myaaptha.domain.finance;
import static org.assertj.core.api.Assertions.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static com.myaaptha.domain.finance.HouseholdProjection.*;

class HouseholdProjectionTest {
 @Test void februaryStartUsesFullYearsAndItemTotalsMatchEveryBudget(){
  var p=new Plan("Home","INR",LocalDate.of(2027,2,1),n("0"),n("3"),n("4"),
   List.of(item("TRAVEL","EXPENSE","100","MONTHLY","2027-02-01",null,"5"),
    item("TRAVEL","EXPENSE","100","MONTHLY","2027-03-01","2028-01-01","0"),
    item("Salary","INCOME","500","MONTHLY","2027-02-01",null,"3")),
   List.of(new Dependant("Child",null,LocalDate.of(2009,6,1),21,18,n("20"),n("50"),n("10"),n("3"),60,n("1"))),List.of(),List.of());
  var result=calculate(p,30);
  assertThat(result.years()).hasSize(30);
  assertThat(result.years().getFirst().period()).isEqualTo("2027-02 to 2028-01");
  assertThat(result.years().getFirst().spending()).isEqualByComparingTo(result.firstYearSpending());
  assertThat(details(p,1,"Current budget")).filteredOn(l->l.name().equals("TRAVEL")).extracting(Line::payments).containsExactly(12,11);
  for(var opt:result.budgetOptions())for(int year=1;year<=30;year++){
   var lines=details(p,year,opt.name());
   for(String direction:List.of("INCOME","EXPENSE")){
    var row=opt.years().get(year-1);
    assertThat(lines.stream().filter(l->direction.equals(l.direction())).map(Line::total).reduce(BigDecimal.ZERO,BigDecimal::add))
     .isEqualByComparingTo(direction.equals("INCOME")?row.income():row.spending());
   }
  }
 }
 @Test void budgetOptionsCompareThirtyFullPlanYearsAndProtectFixedCosts(){
  var plan=new Plan("Household","INR",LocalDate.of(2027,7,1),n("0"),n("0"),n("0"),
   List.of(item("Salary","INCOME","900","MONTHLY","2027-07-01",null,"0"),
    item("RENT","EXPENSE","800","MONTHLY","2027-07-01",null,"0"),
    item("TRAVEL","EXPENSE","100","MONTHLY","2027-07-01",null,"0")),
   List.of(),List.of(),List.of());
  var options=calculate(plan,30).budgetOptions();
  assertThat(options).hasSize(4).allSatisfy(option->assertThat(option.years()).hasSize(30));
  var smaller=options.get(1);
  assertThat(smaller.firstYearSavings()).containsOnlyKeys("TRAVEL");
  assertThat(smaller.firstYearSavings().get("TRAVEL")).isEqualByComparingTo("60");
  assertThat(smaller.years().getFirst().income()).isEqualByComparingTo("10800");
  assertThat(smaller.years().getFirst().spending()).isEqualByComparingTo("10740");
  assertThat(smaller.years().getLast().balance()).isEqualByComparingTo("1800");
  assertThat(options.getLast().firstCashShortfall()).isEqualTo("2028-07");
 }
 static BigDecimal n(String v){return new BigDecimal(v);}
 static Plan plan(List<Item> items,List<Dependant> people){return new Plan("Household","INR",LocalDate.of(2027,1,1),n("0"),n("0"),n("0"),items,people,List.of(),List.of());}
 static Item item(String name,String direction,String amount,String frequency,String start,String end,String growth){return new Item(name,direction,name,n(amount),frequency,LocalDate.parse(start),end==null?null:LocalDate.parse(end),growth==null?null:n(growth));}
 @Test void cashSchedulesRespectFutureStartsEndDatesAndAnniversaryIncreases(){
  var p=plan(List.of(item("Salary","INCOME","1000","MONTHLY","2027-01-01",null,"10"),item("Rent","EXPENSE","100","MONTHLY","2027-01-01",null,"0"),item("Fees","EXPENSE","300","QUARTERLY","2027-02-01",null,"0"),item("Insurance","EXPENSE","120","YEARLY","2027-03-01",null,"0"),item("Gift","INCOME","50","ONCE","2027-04-01",null,"0"),item("Future rent","INCOME","200","MONTHLY","2028-01-01","2028-02-28","0")),List.of());
  var r=calculate(p,5);
  assertThat(r.months()).hasSize(60);assertThat(r.firstYearIncome()).isEqualByComparingTo("12050");assertThat(r.firstYearSpending()).isEqualByComparingTo("2520");
  assertThat(r.months().get(12).income()).isEqualByComparingTo("1300");assertThat(r.months().get(14).income()).isEqualByComparingTo("1100");
  assertThat(r.quarters()).hasSize(20);assertThat(r.years()).hasSize(5);
 }
 @Test void dependantsTransitionInBirthdayMonthsAndStopAtChosenSupportAge(){
  var child=new Dependant("Child",null,LocalDate.of(2008,5,15),21,18,n("100"),n("500"),n("25"),n("0"),60,n("1"));
  var parent=new Dependant("Parent",null,LocalDate.of(1967,3,1),120,18,n("0"),n("0"),n("100"),n("0"),60,n("2"));
  var r=calculate(plan(List.of(),List.of(child,parent)),5);
  assertThat(r.months().get(0).spending()).isEqualByComparingTo("625");assertThat(r.months().get(2).spending()).isEqualByComparingTo("725");
  assertThat(r.months().get(27).spending()).isEqualByComparingTo("725");assertThat(r.months().get(28).spending()).isEqualByComparingTo("200");
 }
 @Test void cashReturnsInflationAndNegativeBalancesHaveExplicitSemantics(){
  var p=new Plan("Cash","INR",LocalDate.of(2027,1,1),n("1000"),n("10"),n("10"),List.of(),List.of(),List.of(),List.of());
  var r=calculate(p,5);assertThat(r.months().get(11).balance().doubleValue()).isCloseTo(1100,within(.1));assertThat(r.months().get(11).realBalance().doubleValue()).isCloseTo(1000,within(.1));
  var negative=new Plan("Cash","INR",p.startDate(),n("-1000"),n("0"),n("10"),List.of(),List.of(),List.of(),List.of());
  assertThat(calculate(negative,5).months().get(59).balance()).isEqualByComparingTo("-1000");
 }
 @Test void horizonsScenariosAndGoalsUseTheSameMonthlyEngine(){
  var base=plan(List.of(item("Salary","INCOME","100","MONTHLY","2027-01-01",null,"0")),List.of());
  var p=new Plan(base.name(),base.currency(),base.startDate(),base.openingBalance(),base.inflationPct(),base.annualReturnPct(),base.items(),base.dependants(),List.of(new Scenario("Unchanged",n("0"),n("0"),n("0"))),List.of(new Goal("Goal",n("7000"),5)));
  var r=calculate(p,30);assertThat(r.horizons()).hasSize(6);assertThat(r.horizons().get(5).balance()).isEqualByComparingTo("36000");assertThat(r.scenarios().get(0).balance()).isEqualByComparingTo(r.scenarios().get(1).balance());assertThat(r.goals().get(0).shortfall()).isEqualByComparingTo("1000");
  assertThatThrownBy(()->calculate(p,31)).isInstanceOf(IllegalArgumentException.class);
 }
 @Test void inflationLinkedCostsAndUnknownBirthDatesAreNotSilentlyGuessed(){
  var base=plan(List.of(item("Cost","EXPENSE","100","MONTHLY","2027-01-01",null,null)),List.of(new Dependant("Unknown",null,null,21,18,n("500"),n("500"),n("100"),n("0"),60,n("1"))));
  var p=new Plan(base.name(),base.currency(),base.startDate(),base.openingBalance(),n("5"),base.annualReturnPct(),base.items(),base.dependants(),base.scenarios(),base.goals());
  var r=calculate(p,5);assertThat(r.months().get(12).spending()).isEqualByComparingTo("105");assertThat(r.insights()).anyMatch(v->v.contains("without a birth date"));
 }
}
