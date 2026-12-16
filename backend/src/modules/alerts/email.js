import { escapeHtml } from '../../shared/security.js';

export function accidentEmail({ smsSummary, locationStr, mapLink, snapshot_path, severity }) {
    const emailBodyHtml = smsSummary ? escapeHtml(smsSummary).replace(/\n/g, '<br>') : "Accident Detected";

    const htmlContent = `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden;">
                    <div style="background-color: #d32f2f; color: white; padding: 20px; text-align: center;">
                        <h1 style="margin: 0; font-size: 24px;">🚨 ACCIDENT ALERT</h1>
                        <p style="margin: 5px 0 0 0; font-size: 14px;">Please check this incident</p>
                    </div>
                    
                    <div style="padding: 20px;">
                        <div style="background-color: #fff3f3; padding: 15px; border-left: 5px solid #d9534f; margin-bottom: 20px;">
                            <h3 style="margin: 0 0 10px 0; color: #c62828; font-size: 18px;">Incident Summary</h3>
                            <p style="font-size: 16px; color: #333; line-height: 1.6;">${emailBodyHtml}</p>
                        </div>
                        
                        <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Time:</td>
                                <td style="padding: 10px; font-weight: bold;">${new Date().toLocaleString()}</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Location:</td>
                                <td style="padding: 10px; font-weight: bold;">${escapeHtml(locationStr)}</td>
                            </tr>
                            <tr style="border-bottom: 1px solid #eee;">
                                <td style="padding: 10px; color: #666;">Severity (AI estimate):</td>
                                <td style="padding: 10px; font-weight: bold; color: #d32f2f;">${severity}</td>
                            </tr>
                        </table>

                        ${snapshot_path ?
                        `<div style="margin-bottom: 20px; text-align: center;">
                            <img src="cid:accident_snapshot" alt="Accident Snapshot" style="max-width: 100%; border-radius: 4px; border: 1px solid #ccc;">
                         </div>` : ''
                    }

                        <div style="text-align: center; margin-top: 30px;">
                            <a href="${mapLink}" style="background-color: #1976d2; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">View Location on Maps</a>
                        </div>
                        
                         <div style="text-align: center; margin-top: 15px;">
                            <p style="color: #666; font-size: 12px;">Login to the SmartWay Dashboard for the full forensic report.</p>
                        </div>
                    </div>
                    
                    <div style="background-color: #f5f5f5; padding: 15px; text-align: center; color: #666; font-size: 12px; border-top: 1px solid #e0e0e0;">
                        SmartWay Traffic AI • Automated Alert System
                    </div>
                </div>
                `;

    return htmlContent;
}
