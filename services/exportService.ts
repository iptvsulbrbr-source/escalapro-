
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { getEmployees, getShiftRules, getWorkShifts, getDayTypes, getExchanges, getDepartments, getManualOverrides } from './storage';
import { calculateDayStatus } from './scheduleEngine';
import { Employee, ShiftExchange } from '../types';
import { TimeBankRow, DailyTimeBankDetail } from '../views/TimeBankView';

export interface ExportDataOptions {
  format: 'pdf' | 'excel';
  employeeId?: string;
  startDate?: string;
  endDate?: string;
  statusFilter?: 'ALL' | 'ACTIVE' | 'INACTIVE';
}

const getColorFromTailwind = (tailwindClass: string): [number, number, number] => {
  if (tailwindClass.includes('blue')) return [59, 130, 246]; 
  if (tailwindClass.includes('slate-300') || tailwindClass.includes('gray')) return [203, 213, 225];
  if (tailwindClass.includes('slate-100')) return [241, 245, 249]; 
  if (tailwindClass.includes('orange')) return [251, 146, 60]; 
  if (tailwindClass.includes('red')) return [248, 113, 113]; 
  if (tailwindClass.includes('green')) return [74, 222, 128]; 
  if (tailwindClass.includes('purple')) return [192, 132, 252]; 
  if (tailwindClass.includes('yellow')) return [250, 204, 21]; 
  return [255, 255, 255]; 
};

const formatMins = (totalMinutes: number): string => {
    const absMinutes = Math.abs(totalMinutes);
    const hours = Math.floor(absMinutes / 60);
    const mins = absMinutes % 60;
    const timeStr = `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`;
    if (totalMinutes > 0) return `+${timeStr}`;
    if (totalMinutes < 0) return `-${timeStr}`;
    if (totalMinutes === 0) return `00:00`;
    return timeStr; 
};

const calculatePeriods = (start: string, end: string, breakStart: string, breakMins: number): string => {
    if (!breakStart || breakMins <= 0) return `${start} - ${end}`;
    const [bh, bm] = breakStart.split(':').map(Number);
    const breakEndMins = bh * 60 + bm + breakMins;
    const breakEndH = Math.floor(breakEndMins / 60) % 24;
    const breakEndMin = breakEndMins % 60;
    const breakEndStr = `${breakEndH.toString().padStart(2,'0')}:${breakEndMin.toString().padStart(2,'0')}`;
    return `${start} - ${breakStart} / ${breakEndStr} - ${end}`;
};

export const exportScheduleToPDF = (startDate: Date, endDate: Date) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  const employees = getEmployees().filter(e => e.active);
  const rules = getShiftRules();
  const shifts = getWorkShifts();
  const dayTypes = getDayTypes();
  const exchanges = getExchanges();
  const overrides = getManualOverrides();

  // Helper to generate date range
  const dates: Date[] = [];
  let curr = new Date(startDate);
  while (curr <= endDate) {
    dates.push(new Date(curr));
    curr.setDate(curr.getDate() + 1);
  }

  // Header
  doc.setFontSize(18);
  doc.text("Escala de Trabalho", 14, 15);
  doc.setFontSize(10);
  doc.text(`Período: ${startDate.toLocaleDateString('pt-BR')} a ${endDate.toLocaleDateString('pt-BR')}`, 14, 22);

  // Table Data
  const headRow = ['Colaborador', ...dates.map(d => d.getDate().toString())];
  
  const bodyRows = employees.map(emp => {
    const row = [emp.name];
    dates.forEach(d => {
      const status = calculateDayStatus(
        d.toISOString().split('T')[0],
        emp.scheduleConfig,
        emp.absences,
        rules,
        shifts,
        dayTypes,
        exchanges,
        emp.id,
        overrides
      );
      
      let code = '-';
      if (status.type === 'WORK') code = status.shiftCode || 'T';
      else if (status.type === 'OFF') code = 'F';
      else if (status.type === 'VACATION') code = 'FE';
      else if (status.type === 'ABSENCE') code = 'AU';
      
      row.push(code);
    });
    return row;
  });

  autoTable(doc, {
    head: [headRow],
    body: bodyRows,
    startY: 30,
    theme: 'grid',
    styles: { fontSize: 7, cellPadding: 1, halign: 'center' },
    headStyles: { fillColor: [63, 81, 181], fontSize: 6 },
    columnStyles: { 0: { halign: 'left', cellWidth: 35, fontStyle: 'bold' } }, // Name column
    didParseCell: (data) => {
        if (data.section === 'head' && data.column.index > 0) {
             const dateIndex = data.column.index - 1;
             if (dateIndex >= 0 && dateIndex < dates.length) {
                 const d = dates[dateIndex];
                 if (d.getDay() === 0 || d.getDay() === 6) {
                     data.cell.styles.fillColor = [220, 53, 69]; // Red for weekend headers
                 }
             }
        }
        if (data.section === 'body' && data.column.index > 0) {
            const code = data.cell.raw;
            if (code === 'F') {
                data.cell.styles.fillColor = [241, 245, 249]; // Slate 100
                data.cell.styles.textColor = [148, 163, 184]; // Slate 400
            } else if (code === 'FE') {
                data.cell.styles.fillColor = [255, 237, 213]; // Orange 100
                data.cell.styles.textColor = [194, 65, 12]; // Orange 700
            } else if (code === 'AU') {
                data.cell.styles.fillColor = [254, 226, 226]; // Red 100
                data.cell.styles.textColor = [185, 28, 28]; // Red 700
            } else if (code !== '-') {
                data.cell.styles.fontStyle = 'bold';
            }
        }
    }
  });

  doc.save(`Escala_${startDate.toISOString().split('T')[0]}.pdf`);
};

export const exportTimeBankReport = (
  data: TimeBankRow[], 
  periodLabel: string, 
  format: 'pdf' | 'excel',
  settings: any
) => {
  
  if (format === 'excel') {
    const excelRows: any[] = [];

    data.forEach(empData => {
       excelRows.push({
          Colaborador: `FUNCIONÁRIO: ${empData.employee.name.toUpperCase()} (${empData.employee.role})`,
          Data: '', Dia: '', Periodos: '', Intervalo: '', Trabalhado: '', Extra_Manual: '', Saldo_Dia: '', Obs: ''
       });

       empData.details.forEach(day => {
          let periods = '';
          if (day.shiftTime && day.shiftTime.includes('-')) {
             const [entry, exit] = day.shiftTime.split('-').map(s => s.trim());
             if (day.breakStartTime && day.breakDuration) {
                periods = calculatePeriods(entry, exit, day.breakStartTime, day.breakDuration);
             } else {
                periods = day.shiftTime;
             }
          }

          // Monta a Obs com troca se houver
          let obsFinal = day.description;
          if (day.swapDetails) {
             obsFinal += ` (Troca ${day.swapDetails})`;
          }

          excelRows.push({
             Colaborador: empData.employee.name, 
             Data: new Date(day.date).toLocaleDateString('pt-BR'),
             Dia: day.dayOfWeek.toUpperCase(),
             Periodos: periods,
             Intervalo: day.breakDuration ? `${day.breakDuration}m` : '-',
             Trabalhado: formatMins(Math.abs(day.workedMinutes)).replace('+','').replace('-',''), 
             Extra_Manual: day.manualExtraMinutes > 0 ? formatMins(day.manualExtraMinutes) : '-',
             Saldo_Dia: formatMins(day.balanceMinutes),
             Obs: obsFinal
          });
       });

       // AJUSTES ROW
       if (empData.adjustmentsList && empData.adjustmentsList.length > 0) {
          const adjDesc = empData.adjustmentsList.map(a => `${a.reason} (${formatMins(a.minutes)})`).join('; ');
          excelRows.push({
             Colaborador: 'AJUSTES MANUAIS',
             Obs: adjDesc
          });
       }

       excelRows.push({
          Colaborador: 'RESUMO DO PERÍODO',
          Trabalhado: `REALIZADO: ${empData.formattedRealized}`,
          Extra_Manual: `EXTRAS (MANUAL): ${empData.formattedExtra}`,
          Saldo_Dia: `SALDO FINAL: ${empData.formattedBalance}`
       });
       excelRows.push({}); 
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Extrato Detalhado");
    XLSX.writeFile(wb, `BancoHoras_Detalhado_${periodLabel.replace(/\//g,'-')}.xlsx`);
    return;
  }

  const doc = new jsPDF('p', 'mm', 'a4');
  
  data.forEach((empData, index) => {
     if (index > 0) doc.addPage();

     doc.setFillColor(63, 81, 181); 
     doc.rect(0, 0, 210, 40, 'F');
     
     doc.setTextColor(255, 255, 255);
     doc.setFontSize(18);
     doc.text("Espelho de Ponto / Banco de Horas", 14, 15);
     
     doc.setFontSize(10);
     doc.text(`Período: ${periodLabel}`, 14, 25);
     doc.text(`Emissão: ${new Date().toLocaleDateString('pt-BR')}`, 14, 30);

     doc.setTextColor(0, 0, 0);
     doc.setFontSize(12);
     doc.text(`Colaborador: ${empData.employee.name.toUpperCase()}`, 14, 50);
     doc.setFontSize(10);
     doc.text(`Cargo: ${empData.employee.role}`, 14, 56);
     
     const tableBody = empData.details.map(day => {
        let periods = '-';
        
        if (day.shiftTime && day.shiftTime.includes('-')) {
           const [entry, exit] = day.shiftTime.split('-').map(s => s.trim());
           if (day.breakStartTime && day.breakDuration && day.workedMinutes > 0) {
              periods = calculatePeriods(entry, exit, day.breakStartTime, day.breakDuration);
           } else {
              periods = day.workedMinutes > 0 ? day.shiftTime : '-';
           }
        }
        
        const balanceStr = formatMins(day.balanceMinutes);
        const extraStr = day.manualExtraMinutes > 0 ? formatMins(day.manualExtraMinutes) : '-';
        const breakStr = (day.breakDuration && day.workedMinutes > 0) ? `${day.breakDuration}m` : '-';
        
        // Inclui troca na descrição
        let desc = day.description;
        if (day.swapDetails) {
           desc += `\n[Troca ${day.swapDetails}]`;
        }

        return [
           new Date(day.date).toLocaleDateString('pt-BR'),
           day.dayOfWeek.toUpperCase(),
           desc,
           periods,
           breakStr,
           formatMins(Math.abs(day.workedMinutes)).replace('+','').replace('-',''), 
           extraStr,
           balanceStr
        ];
     });

     autoTable(doc, {
        startY: 65,
        head: [['Data', 'Dia', 'Ocorrência', 'Períodos', 'Int.', 'Trab.', 'Extra', 'Saldo']],
        body: tableBody,
        theme: 'grid',
        headStyles: { fillColor: [63, 81, 181], fontSize: 8 },
        styles: { fontSize: 7, cellPadding: 2, halign: 'center' },
        columnStyles: { 
           0: { cellWidth: 18 },
           2: { halign: 'left', cellWidth: 35 }, // Ocorrência mais larga para caber troca
           3: { cellWidth: 25, fontSize: 6 }, 
           6: { textColor: [34, 197, 94] }, // Extra verde
           7: { fontStyle: 'bold' } // Balance
        },
        didParseCell: (data) => {
           if (data.section === 'body' && data.column.index === 7) {
              const val = data.cell.raw as string;
              if (val.includes('-')) data.cell.styles.textColor = [220, 53, 69]; 
              else if (val.includes('+')) data.cell.styles.textColor = [40, 167, 69]; 
              else data.cell.styles.textColor = [150, 150, 150]; 
           }
        }
     });

     let finalY = (doc as any).lastAutoTable.finalY + 5;

     // SECTION AJUSTES
     if (empData.adjustmentsList && empData.adjustmentsList.length > 0) {
        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.text("AJUSTES MANUAIS NO PERÍODO:", 14, finalY + 5);
        doc.setFont("helvetica", "normal");
        
        let adjY = finalY + 10;
        empData.adjustmentsList.forEach(adj => {
           const txt = `• ${new Date(adj.date).toLocaleDateString('pt-BR')}: ${adj.reason} (${formatMins(adj.minutes)})`;
           doc.text(txt, 14, adjY);
           adjY += 4;
        });
        finalY = adjY + 5;
     } else {
        finalY += 10;
     }
     
     autoTable(doc, {
        startY: finalY,
        head: [['PREVISTO', 'REALIZADO', 'EXTRAS (MANUAL)', 'AJUSTES', 'SALDO FINAL']],
        body: [[
           empData.formattedExpected, 
           empData.formattedRealized, 
           empData.formattedExtra,
           empData.formattedAdjustments, 
           empData.formattedBalance
        ]],
        theme: 'grid',
        headStyles: { fillColor: [50, 50, 50], halign: 'center' },
        bodyStyles: { 
           halign: 'center', 
           fontStyle: 'bold', 
           fontSize: 10,
           fillColor: [240, 240, 240] 
        },
        didParseCell: (data) => {
           if (data.section === 'body' && data.column.index === 2) {
              data.cell.styles.textColor = [34, 197, 94]; // Green for Extra column
           }
           if (data.section === 'body' && data.column.index === 4) {
              if (empData.balanceMinutes < 0) {
                 data.cell.styles.textColor = [255, 255, 255];
                 data.cell.styles.fillColor = [220, 53, 69]; 
              } else if (empData.balanceMinutes > 0) {
                 data.cell.styles.textColor = [255, 255, 255];
                 data.cell.styles.fillColor = [40, 167, 69]; 
              }
           }
        }
     });
     
     doc.setFontSize(8);
     doc.setTextColor(150);
     doc.text("Relatório gerado pelo sistema Escala Pro+", 14, 285);
  });

  doc.save(`BancoHoras_Detalhado_${periodLabel.replace(/\//g,'-')}.pdf`);
};

export const exportEmployeesData = (options: ExportDataOptions) => {
  let employees = getEmployees();
  const departments = getDepartments();
  const shifts = getWorkShifts();
  const rules = getShiftRules();
  const allExchanges = getExchanges(); 

  if (options.employeeId) {
    employees = employees.filter(e => e.id === options.employeeId);
  }

  if (options.statusFilter && options.statusFilter !== 'ALL') {
    const isActive = options.statusFilter === 'ACTIVE';
    employees = employees.filter(e => e.active === isActive);
  }

  const processedData = employees.map(emp => {
    const dept = departments.find(d => d.id === emp.departmentId);
    const rule = rules.find(r => r.id === emp.scheduleConfig?.ruleId);
    
    const defaultShift = shifts.find(s => s.id === emp.scheduleConfig?.shiftId);
    let shiftText = defaultShift ? `${defaultShift.name} (${defaultShift.startTime}-${defaultShift.endTime})` : 'Não definido';
    let statusText = emp.active ? 'Ativo' : 'Inativo';

    const todayStr = new Date().toISOString().split('T')[0];
    const rangeStart = options.startDate || todayStr;
    const rangeEnd = options.endDate || '2099-12-31';

    const empExchanges = allExchanges.filter(x => 
      x.status === 'APPROVED' && 
      (x.requesterId === emp.id || x.targetId === emp.id) &&
      x.date >= rangeStart && x.date <= rangeEnd
    );

    if (empExchanges.length > 0) {
      statusText += '/Troca';
      const swapInfo = empExchanges.map(x => {
        const relevantDate = (x.requesterId === emp.id) ? (x.targetDate || x.date) : x.date; 
        const dateFormatted = relevantDate.split('-').reverse().slice(0,2).join('/');
        
        const statusOnSwapDay = calculateDayStatus(
          relevantDate, emp.scheduleConfig, emp.absences, rules, shifts, getDayTypes(), allExchanges, emp.id
        );

        if (statusOnSwapDay.type === 'WORK' && statusOnSwapDay.shiftTime) {
           return `${dateFormatted} AS ${statusOnSwapDay.shiftTime}`;
        } else if (statusOnSwapDay.type === 'OFF') {
           return `${dateFormatted} (FOLGA)`;
        }
        return `${dateFormatted} (TROCA)`;
      }).join(', ');

      shiftText = `${shiftText} - TROCOU PARA (${swapInfo})`;
    }

    return {
      raw: emp,
      Nome: emp.name,
      Cargo: emp.role,
      Departamento: dept?.name || '-',
      Unidade: '-',
      Admissao: new Date(emp.hireDate).toLocaleDateString('pt-BR'),
      Email: emp.email || '-',
      Status: statusText,
      Turno: shiftText,
      Regra: rule ? rule.name : '-'
    };
  });

  if (options.format === 'excel') {
    const excelData = processedData.map(({ raw, ...rest }) => rest);
    const ws = XLSX.utils.json_to_sheet(excelData);
    const wb = XLSX.utils.book_new();
    const sheetName = options.employeeId ? "Ficha Colaborador" : "Lista Colaboradores";
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    const fileName = options.employeeId 
      ? `Ficha_${employees[0].name.replace(/\s+/g, '_')}.xlsx`
      : `Colaboradores_EscalaProPlus_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, fileName);
    return;
  }

  if (options.format === 'pdf') {
    // MODIFICAÇÃO: Se não houver ID específico (Todos) e for PDF, 
    // gera um documento com uma página por colaborador (Ficha Individual em lote).
    if (!options.employeeId) {
       generateMultiPageEmployeesPDF(processedData, options);
    } else {
       // Apenas um
       generateSingleEmployeePDF(processedData[0], options);
    }
  }
};

// NOVO: Gera fichas de todos os colaboradores em um único PDF (uma ficha por página)
const generateMultiPageEmployeesPDF = (dataList: any[], options: ExportDataOptions) => {
  const doc = new jsPDF('p', 'mm', 'a4');
  
  dataList.forEach((data, index) => {
     if (index > 0) doc.addPage();
     renderEmployeeSheet(doc, data, options);
  });

  doc.save(`Fichas_Colaboradores_${new Date().toISOString().split('T')[0]}.pdf`);
};

const generateSingleEmployeePDF = (data: any, options: ExportDataOptions) => {
  const doc = new jsPDF('p', 'mm', 'a4'); 
  renderEmployeeSheet(doc, data, options);
  doc.save(`Ficha_${data.raw.name.replace(/\s+/g, '_')}.pdf`);
};

// Helper para renderizar o conteúdo da ficha (reutilizado)
const renderEmployeeSheet = (doc: jsPDF, data: any, options: ExportDataOptions) => {
  const emp = data.raw as Employee;
  
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, 210, 40, 'F');
  
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text(emp.name, 20, 20);
  doc.setFontSize(12);
  doc.text(emp.role, 20, 30);
  
  try {
    if (emp.avatarUrl && emp.avatarUrl.startsWith('data:image')) {
       doc.addImage(emp.avatarUrl, 'PNG', 160, 10, 25, 25, undefined, 'FAST');
    }
  } catch (e) {}
  
  doc.setTextColor(0, 0, 0);
  let y = 60;
  
  doc.setFontSize(14);
  doc.text("Dados Cadastrais", 20, y);
  doc.setLineWidth(0.5);
  doc.line(20, y+2, 190, y+2);
  
  y += 10;
  doc.setFontSize(10);
  doc.text(`Email: ${data.Email}`, 20, y);
  doc.text(`Data de Admissão: ${data.Admissao}`, 110, y);
  
  y += 8;
  doc.text(`Status: ${data.Status}`, 20, y);
  
  y += 20;
  doc.setFontSize(14);
  doc.text("Alocação e Turno", 20, y);
  doc.line(20, y+2, 190, y+2);
  
  y += 10;
  doc.setFontSize(10);
  doc.text(`Departamento: ${data.Departamento}`, 20, y);
  
  y += 8;
  doc.text(`Regra de Escala: ${data.Regra}`, 20, y);
  
  const splitTurno = doc.splitTextToSize(`Turno Definido: ${data.Turno}`, 170);
  doc.text(splitTurno, 20, y + 8);
  
  // Footer
  doc.setFontSize(8);
  doc.setTextColor(150);
  doc.text(`Ficha gerada pelo sistema Escala Pro+ em ${new Date().toLocaleDateString('pt-BR')}`, 20, 280);
};

const generateEmployeesListPDF = (data: any[], options: ExportDataOptions) => {
  // Mantido para referência ou uso futuro, mas agora "Todos" usa MultiPage Sheet
  const doc = new jsPDF('l', 'mm', 'a4'); 
  doc.setFontSize(18);
  doc.text("Relatório de Colaboradores - Escala Pro+", 14, 15);
  // ... (código existente da lista)
};

export const exportManagerReportToPDF = () => {
  const doc = new jsPDF('p', 'mm', 'a4');
  const employees = getEmployees();
  doc.setFontSize(22);
  doc.text("Resumo Gerencial - Escala Pro+", 14, 20);
  doc.setFontSize(12);
  doc.text(`Data: ${new Date().toLocaleDateString('pt-BR')}`, 14, 30);
  let y = 45;
  doc.setDrawColor(200);
  doc.setFillColor(245, 247, 250);
  doc.rect(14, y, 180, 40, 'FD');
  doc.setFontSize(10);
  doc.text("Total de Colaboradores", 20, y + 10);
  doc.setFontSize(16);
  doc.text(employees.length.toString(), 20, y + 20);
  doc.setFontSize(10);
  doc.text("Colaboradores Ativos", 80, y + 10);
  doc.setFontSize(16);
  doc.text(employees.filter(e => e.active).length.toString(), 80, y + 20);
  y += 50;
  const depts = getDepartments();
  doc.setFontSize(14);
  doc.text("Distribuição por Setor", 14, y);
  y += 10;
  const deptData = depts.map(d => {
    const count = employees.filter(e => e.departmentId === d.id).length;
    return [d.name, count.toString()];
  });
  autoTable(doc, {
    head: [['Departamento', 'Qtd. Funcionários']],
    body: deptData,
    startY: y,
    theme: 'striped'
  });
  doc.save("Resumo_Gerencial.pdf");
};
